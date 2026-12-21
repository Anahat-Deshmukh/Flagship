import type { Evaluation } from '@flagship/sdk'
import type { EvaluationInput } from './contracts.js'
import { bucketFor, inRollout, isRolloutPercentage } from './rollout.js'

// Only configurations with no attribute rules are supported before Code0 activity 3.
type Input = EvaluationInput<never> & { rolloutOverride?: number }
export type Decision = Evaluation & { bucket: number | null }

function validList(ids: readonly string[]) {
  return Array.isArray(ids) && ids.every((id) => typeof id === 'string' && id.trim().length > 0)
}

function validSettings(config: NonNullable<Input['configuration']>) {
  return (
    Number.isSafeInteger(config.version) &&
    config.version > 0 &&
    typeof config.enabled === 'boolean' &&
    typeof config.onValue === 'boolean' &&
    typeof config.offValue === 'boolean' &&
    typeof config.fallbackValue === 'boolean' &&
    isRolloutPercentage(config.rollout) &&
    validList(config.allowlist) &&
    validList(config.blocklist) &&
    Array.isArray(config.rules) &&
    config.rules.length === 0
  )
}

export function evaluate(input: Input, timestamp = new Date().toISOString()): Decision {
  const { flagKey, environmentId, environment, userId, configuration: config } = input
  const base = { flagKey, environment, timestamp }
  function fallback(): Decision {
    return {
      ...base,
      version: null,
      value: input.defaultValue === true,
      enabled: false,
      reason: 'FALLBACK',
      bucket: null,
    }
  }
  // A preview cannot repair a malformed stored configuration by masking its percentage.
  if (!config || !validSettings(config)) return fallback()
  const percentage = input.rolloutOverride === undefined ? config.rollout : input.rolloutOverride

  const decide = (
    reason: Evaluation['reason'],
    enabled: boolean,
    bucket: number | null = null,
  ): Decision => ({
    ...base,
    version: config.version,
    reason,
    enabled,
    bucket,
    value: enabled ? config.onValue : config.offValue,
  })

  if (!config.enabled) return decide('DISABLED', false)
  if (config.blocklist.includes(userId)) return decide('BLOCKLIST', false)
  if (config.allowlist.includes(userId)) return decide('ALLOWLIST', true)

  try {
    const bucket = bucketFor(flagKey, environmentId, userId)
    return decide('PERCENTAGE_ROLLOUT', inRollout(bucket, percentage), bucket)
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return fallback()
    throw error
  }
}
