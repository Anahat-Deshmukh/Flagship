import { createHash, randomBytes } from 'node:crypto'
import type { Types } from 'mongoose'
import type { GetModels } from '../models/index.js'
import { ApiError } from '../middleware/errors.js'
import {
  environment,
  readProject,
  record,
  writeProject,
  writableEnvironment,
  type Scope,
  type WriteContext,
} from '../storage/scope.js'

interface KeyRecord {
  _id: Types.ObjectId
  demo?: boolean
  name: string
  prefix: string
  environment: Types.ObjectId
  createdAt: Date
  revokedAt?: Date | null
}

// Build response and audit data from an explicit allowlist, including for newly saved documents.
function summary(row: KeyRecord) {
  return {
    id: row._id.toString(),
    name: row.name,
    demo: row.demo,
    prefix: row.prefix,
    environmentId: row.environment.toString(),
    createdAt: row.createdAt,
    revokedAt: row.revokedAt ?? null,
  }
}

async function issue(
  ctx: WriteContext,
  environmentId: Types.ObjectId,
  name: string,
  previous?: KeyRecord,
) {
  const secret = 'fs_env_' + randomBytes(32).toString('base64url')
  const digest = createHash('sha256').update(secret).digest('hex')
  const row = await new ctx.models.ApiKey({
    project: ctx.project._id,
    environment: environmentId,
    name,
    prefix: secret.slice(0, 15),
    digest,
  }).save({ session: ctx.session })
  const key = summary(row)
  await record(ctx, {
    action: previous ? 'key.rotated' : 'key.created',
    environmentId,
    resource: key.id,
    before: previous && summary(previous),
    after: key,
  })
  return { key, secret }
}

export function apiKeys(getModels: GetModels) {
  return {
    async list(scope: Scope, id: string, page: number, limit: number) {
      const ctx = await readProject(getModels, scope)
      const env = environment(ctx, id)
      const filter = { project: ctx.project._id, environment: env._id }
      const { ApiKey } = ctx.models
      const [rows, total] = await Promise.all([
        ApiKey.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        ApiKey.countDocuments(filter),
      ])
      return { items: rows.map(summary), page, limit, total }
    },

    create(scope: Scope, id: string, name: string, confirmed?: boolean) {
      return writeProject(getModels, scope, async (ctx) => {
        const env = writableEnvironment(ctx, id, confirmed)
        return issue(ctx, env._id, name)
      })
    },

    retire(
      scope: Scope,
      id: string,
      keyId: string,
      action: 'rotate' | 'revoke',
      confirmed?: boolean,
    ) {
      return writeProject(getModels, scope, async (ctx) => {
        const env = writableEnvironment(ctx, id, confirmed)
        const revokedAt = new Date()
        const previous = await ctx.models.ApiKey.findOneAndUpdate(
          {
            _id: keyId,
            project: ctx.project._id,
            environment: env._id,
            revokedAt: null,
          },
          { $set: { revokedAt } },
          { session: ctx.session, returnDocument: 'before' },
        ).lean()
        if (!previous) throw new ApiError(404, 'KEY_NOT_FOUND', 'Active key not found.')
        if (action === 'rotate' && previous.demo)
          throw new ApiError(409, 'DEMO_KEY', 'Reconnect the shop from the demo page.')
        if (action === 'rotate') return issue(ctx, env._id, previous.name, previous)
        const before = summary(previous)
        await record(ctx, {
          action: 'key.revoked',
          resource: keyId,
          environmentId: env._id,
          before,
          after: { ...before, revokedAt },
        })
      })
    },
  }
}
