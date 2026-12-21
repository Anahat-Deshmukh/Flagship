import type { Types } from 'mongoose'
import type { z } from 'zod'
import { prepare } from '../engine/evaluate.js'
import { isRolloutPercentage } from '../engine/rollout.js'
import type { Configuration } from '../models/configuration.js'
import type { GetModels } from '../models/index.js'
import { ApiError } from '../middleware/errors.js'
import {
  environment,
  readProject,
  record,
  writeProject,
  writableEnvironment,
  type Scope,
} from '../storage/scope.js'
import { activeFlag, configView, readConfig, readSettings, stale } from './flags.js'
import type { configurationEdit, preview, rollback } from '../validators/releases.js'

type Update = z.output<typeof configurationEdit> | z.output<typeof rollback>

function forEnvironment(configs: Configuration[], id: Types.ObjectId) {
  return Array.isArray(configs) ? configs.filter((c) => id.equals(c?.environment)) : []
}

function findConfig(configs: Configuration[], id: Types.ObjectId) {
  const matches = forEnvironment(configs, id)
  if (matches.length > 1) {
    throw new ApiError(
      409,
      'DUPLICATE_CONFIGURATION',
      'Multiple configurations for this environment.',
    )
  }
  const [config] = matches
  if (!config) throw new ApiError(404, 'CONFIG_NOT_FOUND', 'Configuration not found.')
  return config
}

export function configurations(getModels: GetModels) {
  return {
    async preview(
      scope: Scope,
      flagId: string,
      environmentId: string,
      input: z.output<typeof preview>,
    ) {
      const ctx = await readProject(getModels, scope)
      const env = environment(ctx, environmentId)
      const flag = await activeFlag(ctx, flagId)
      const matches = forEnvironment(flag.configurations, env._id)
      const saved = matches.length === 1 && matches[0] ? readSettings(matches[0]) : null
      const run = prepare({
        flagKey: flag.key,
        environmentId: env._id.toHexString(),
        environment: env.key,
        userId: input.userId,
        defaultValue: input.defaultValue,
        rolloutOverride: input.rollout,
        attributes: input.attributes,
        configuration: saved,
      })
      const decision = run(input.userId)
      if (!input.sampleSize) return { simulated: true, ...decision }
      const buckets = Array.from({ length: 20 }, (_, i) => ({
        start: i * 500,
        enabled: 0,
        disabled: 0,
      }))
      let enabled = 0
      for (let i = 0; i < input.sampleSize; i++) {
        const sample = run('sample-' + i)
        if (sample.enabled) enabled++
        if (sample.bucket !== null)
          buckets[Math.floor(sample.bucket / 500)]![sample.enabled ? 'enabled' : 'disabled']++
      }
      return {
        simulated: true,
        ...decision,
        distribution: { total: input.sampleSize, enabled, buckets },
      }
    },

    async history(
      scope: Scope,
      flagId: string,
      environmentId: string,
      page: number,
      limit: number,
    ) {
      const ctx = await readProject(getModels, scope)
      const env = environment(ctx, environmentId)
      const flag = await activeFlag(ctx, flagId)
      const current = findConfig(flag.configurations, env._id)
      const filter = { project: ctx.project._id, flag: flagId, 'snapshot.environment': env._id }
      const { FlagVersion } = ctx.models
      const [rows, total] = await Promise.all([
        FlagVersion.find(filter)
          .sort({ 'snapshot.version': -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        FlagVersion.countDocuments(filter),
      ])
      return {
        current: configView(current),
        items: rows.map((row) => ({
          ...configView(row.snapshot),
          supersededAt: row.supersededAt,
          supersededBy: row.actor,
        })),
        page,
        limit,
        total,
      }
    },

    change(scope: Scope, flagId: string, environmentId: string, update: Update) {
      return writeProject(getModels, scope, async (ctx) => {
        const { project, models, session } = ctx
        const env = writableEnvironment(ctx, environmentId, update.confirmProduction)
        const flag = await activeFlag(ctx, flagId, session)
        const before = readConfig(findConfig(flag.configurations, env._id))
        if (before.version !== update.version) throw stale()
        const parent = { project: project._id, flag: flag._id }
        let after: Configuration
        if ('targetVersion' in update) {
          const previous = await models.FlagVersion.findOne({
            ...parent,
            'snapshot.environment': env._id,
            'snapshot.version': update.targetVersion,
          })
            .session(session)
            .lean()
          if (!previous) throw new ApiError(404, 'VERSION_NOT_FOUND', 'Version not found.')
          after = { ...readConfig(previous.snapshot), version: before.version + 1 }
        } else {
          const { enabled, rollout, onValue, offValue, fallbackValue, allowlist, blocklist } =
            update
          after = {
            environment: env._id,
            version: before.version + 1,
            enabled: enabled ?? before.enabled,
            rollout: rollout ?? before.rollout,
            onValue: onValue ?? before.onValue,
            offValue: offValue ?? before.offValue,
            fallbackValue: fallbackValue ?? before.fallbackValue,
            allowlist: allowlist ?? before.allowlist,
            blocklist: blocklist ?? before.blocklist,
            rules: update.rules ?? before.rules,
          }
        }

        if (!isRolloutPercentage(after.rollout)) {
          throw new ApiError(
            409,
            'INVALID_ROLLOUT',
            'This version has invalid rollout precision. Supply a corrected percentage in a new edit.',
          )
        }
        const nextView = configView(after)
        const result = await models.Flag.updateOne(
          {
            _id: flagId,
            project: project._id,
            archived: false,
            configurations: { $elemMatch: { environment: env._id, version: update.version } },
          },
          { $set: { 'configurations.$': after } },
          { session, runValidators: true },
        )
        if (result.modifiedCount !== 1) throw stale()
        await new models.FlagVersion({ ...parent, snapshot: before, actor: project.owner }).save({
          session,
        })
        const action =
          'targetVersion' in update ? 'configuration.rolled_back' : 'configuration.updated'
        await record(ctx, {
          action,
          environmentId: env._id,
          resource: flagId,
          before: configView(before),
          after: nextView,
        })
        return nextView
      })
    },
  }
}
