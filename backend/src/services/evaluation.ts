import type { Configuration } from '../models/configuration.js'
import type { EvaluationContext } from '@flagship/sdk'
import { evaluate } from '../engine/evaluate.js'
import type { EvaluationScope } from '../middleware/evaluation.js'
import { ApiError } from '../middleware/errors.js'
import type { GetModels } from '../models/index.js'
import { readSettings } from './flags.js'
import { environment, readProject, type Scope } from '../storage/scope.js'

export const demoKeys = ['dark-mode', 'new-checkout', 'beta-search', 'premium-reports'] as const
const dayMs = 86400000
function today() {
  return Math.floor(Date.now() / dayMs) * dayMs
}

export async function decisions(
  getModels: GetModels,
  scope: EvaluationScope,
  input: EvaluationContext & { flagKey?: string; defaultValue?: boolean },
) {
  const { Flag, Metric } = await getModels()
  const { project, environment: env, label, demo } = scope
  const filter = {
    project,
    archived: false,
    ...(input.flagKey ? { key: input.flagKey } : demo ? { key: { $in: demoKeys } } : {}),
  }
  const rows = await Flag.aggregate<{ key: string; configurations: Configuration[] }>([
    { $match: filter },
    { $limit: 501 },
    {
      $project: {
        key: 1,
        configurations: {
          $filter: {
            input: { $cond: [{ $isArray: '$configurations' }, '$configurations', []] },
            as: 'setting',
            cond: { $eq: ['$$setting.environment', env] },
          },
        },
      },
    },
  ])
  if (rows.length > 500)
    throw new ApiError(
      422,
      'TOO_MANY_FLAGS',
      'Use individual evaluation for projects over 500 active flags.',
    )
  const timestamp = new Date().toISOString()
  const results = rows.map((row) => {
    const settings = row.configurations
    const saved =
      Array.isArray(settings) && settings.length === 1 && settings[0]
        ? readSettings(settings[0])
        : null
    return evaluate(
      {
        ...input,
        flagKey: row.key,
        environment: label,
        environmentId: env.toString(),
        configuration: saved,
      },
      timestamp,
    )
  })
  if (input.flagKey && !results.length) {
    results.push(
      evaluate(
        {
          ...input,
          flagKey: input.flagKey,
          environment: label,
          environmentId: env.toString(),
          configuration: null,
        },
        timestamp,
      ),
    )
  }
  const counted = results.filter((result) => result.reason !== 'FALLBACK')
  if (counted.length) {
    const enabled = counted.filter((result) => result.enabled).length
    // One bounded counter write per request, no user data. Metric failure must not change a decision.
    await Metric.updateOne(
      { project, environment: env, day: new Date(today()) },
      { $inc: { enabled, disabled: counted.length - enabled } },
      { upsert: true },
    ).catch(() => console.warn('Evaluation counter unavailable'))
  }
  return results
}

export async function overview(getModels: GetModels, scope: Scope, id: string) {
  const ctx = await readProject(getModels, scope)
  const env = environment(ctx, id)
  const project = ctx.project._id
  const { Flag, Metric } = ctx.models
  const [stats, metrics] = await Promise.all([
    Flag.aggregate([
      { $match: { project, archived: false } },
      { $unwind: '$configurations' },
      { $match: { 'configurations.environment': env._id } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          enabled: { $sum: { $cond: ['$configurations.enabled', 1, 0] } },
          gradual: {
            $sum: {
              $cond: [
                {
                  $and: [
                    '$configurations.enabled',
                    { $gt: ['$configurations.rollout', 0] },
                    { $lt: ['$configurations.rollout', 100] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Metric.find({ project, environment: env._id, day: { $gte: new Date(today() - 13 * dayMs) } })
      .sort({ day: 1 })
      .lean(),
  ])
  return {
    total: stats[0]?.total ?? 0,
    enabled: stats[0]?.enabled ?? 0,
    gradual: stats[0]?.gradual ?? 0,
    days: Array.from({ length: 14 }, (_, i) => {
      const day = new Date(today() - (13 - i) * dayMs)
      const counts = metrics.find((m) => m.day.getTime() === day.getTime())
      return {
        day: day.toISOString().slice(0, 10),
        enabled: counts?.enabled ?? 0,
        disabled: counts?.disabled ?? 0,
      }
    }),
  }
}
