import { Types } from 'mongoose'
import type { z } from 'zod'
import type { FlagDocument } from '../models/flag.js'
import type { Configuration } from '../models/configuration.js'
import type { GetModels } from '../models/index.js'
import { ApiError } from '../middleware/errors.js'
import { duplicateKey } from '../storage/management.js'
import {
  environment,
  readProject,
  record,
  writeProject,
  writableEnvironment,
  type Scope,
  type ReadContext,
  type WriteContext,
} from '../storage/scope.js'
import * as input from '../validators/releases.js'

function metadata(flag: FlagDocument) {
  const { key, name, description, tags, archived, version } = flag
  return { key, name, description, tags, archived, version }
}

export function readSettings(config: Configuration) {
  const fields = input.storedSettings.safeParse(config)
  return fields.success && config.environment instanceof Types.ObjectId ? fields.data : null
}

export function readConfig(config: Configuration): Configuration {
  const fields = readSettings(config)
  if (!fields)
    throw new ApiError(409, 'INVALID_CONFIGURATION', 'Stored configuration needs repair.')
  return { environment: config.environment, ...fields }
}

export function configView(config: Configuration) {
  const { environment, ...fields } = readConfig(config)
  return { ...fields, environmentId: environment.toString() }
}

function view(flag: FlagDocument, environmentId?: string) {
  const { createdAt, updatedAt, configurations } = flag
  const settings = environmentId
    ? configurations.filter(
        (c) => c?.environment instanceof Types.ObjectId && c.environment.equals(environmentId),
      )
    : configurations
  return {
    id: flag._id.toString(),
    ...metadata(flag),
    createdAt,
    updatedAt,
    configurations: settings.map(configView),
  }
}

function missing() {
  return new ApiError(404, 'FLAG_NOT_FOUND', 'Flag not found.')
}

export function stale() {
  return new ApiError(409, 'STALE_VERSION', 'This version has changed. Refresh and try again.')
}

export async function activeFlag(
  ctx: ReadContext,
  flagId: string,
  session?: WriteContext['session'],
) {
  const flag = await ctx.models.Flag.findOne({
    _id: flagId,
    project: ctx.project._id,
    archived: false,
  })
    .session(session ?? null)
    .lean()
  if (!flag) throw missing()
  return flag
}

type Change =
  | { action: 'edit'; body: z.output<typeof input.flagEdit> }
  | { action: 'archive' | 'restore'; body: z.output<typeof input.flagState> }

export function flags(getModels: GetModels) {
  return {
    async list(scope: Scope, query: z.output<typeof input.flagQuery>) {
      const ctx = await readProject(getModels, scope)
      const { page, limit, tag, q, archived, environmentId, enabled } = query
      const env = environmentId ? environment(ctx, environmentId) : undefined
      // Treat search text literally and never accept client-supplied query operators.
      const match = q ? new RegExp(q.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&'), 'i') : undefined
      const filter = {
        project: ctx.project._id,
        archived,
        ...(tag && { tags: tag }),
        ...(match && { $or: [{ name: match }, { key: match }] }),
        ...(env && {
          configurations: {
            $elemMatch: { environment: env._id, ...(enabled !== undefined && { enabled }) },
          },
        }),
      }
      const sort =
        query.sort === 'name'
          ? 'name _id'
          : query.sort === 'oldest'
            ? 'createdAt _id'
            : '-createdAt -_id'
      const { Flag } = ctx.models
      const [rows, total] = await Promise.all([
        Flag.find(filter)
          .sort(sort)
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        Flag.countDocuments(filter),
      ])
      return { items: rows.map((row) => view(row, environmentId)), page, limit, total }
    },

    async get(scope: Scope, id: string) {
      const ctx = await readProject(getModels, scope)
      const flag = await ctx.models.Flag.findOne({ _id: id, project: ctx.project._id }).lean()
      if (!flag) throw missing()
      return view(flag)
    },

    async create(scope: Scope, draft: z.output<typeof input.flagDraft>) {
      try {
        return await writeProject(getModels, scope, async (ctx) => {
          const flag = await new ctx.models.Flag({
            ...draft,
            project: ctx.project._id,
            configurations: ctx.project.environments.map((e) => ({ environment: e._id })),
          }).save({ session: ctx.session })
          const row = flag.toObject()
          await record(ctx, {
            action: 'flag.created',
            resource: row._id.toString(),
            after: metadata(row),
          })
          return view(row)
        })
      } catch (error) {
        if (duplicateKey(error))
          throw new ApiError(
            409,
            'DUPLICATE_FLAG_KEY',
            'Key already in use. Restore the flag if archived.',
          )
        throw error
      }
    },

    change(scope: Scope, id: string, change: Change) {
      return writeProject(getModels, scope, async (ctx) => {
        const { models, project, session } = ctx
        const archived = change.action === 'restore'
        const filter = { _id: id, project: project._id, archived }
        const current = await models.Flag.findOne(filter).session(session).lean()
        if (!current) throw missing()
        if (current.version !== change.body.version) throw stale()
        if (change.action !== 'edit') {
          for (const config of current.configurations) {
            if (config.enabled)
              writableEnvironment(ctx, config.environment.toString(), change.body.confirmProduction)
          }
        }
        const fields =
          change.action === 'edit'
            ? {
                name: change.body.name,
                description: change.body.description,
                tags: change.body.tags,
              }
            : { archived: !archived }
        const updated = await models.Flag.findOneAndUpdate(
          { ...filter, version: change.body.version },
          { $set: fields, $inc: { version: 1 } },
          { session, runValidators: true, returnDocument: 'after' },
        ).lean()
        if (!updated) throw stale()
        const actions = { edit: 'flag.edited', archive: 'flag.archived', restore: 'flag.restored' }
        await record(ctx, {
          action: actions[change.action],
          resource: id,
          before: metadata(current),
          after: metadata(updated),
        })
        return view(updated)
      })
    },
  }
}
