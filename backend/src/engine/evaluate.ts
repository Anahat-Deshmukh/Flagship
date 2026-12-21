import type { Evaluation } from '@flagship/sdk'
import type { EvaluationInput } from './contracts.js'
import { bucketFor, inRollout, isRolloutPercentage } from './rollout.js'
import { firstMatch, rules, type Rule } from './targeting.js'

type Input = EvaluationInput<Rule> & { rolloutOverride?: number }
export type Decision = Evaluation & { bucket: number | null }

function validList(ids: readonly string[]) {
  return (
    Array.isArray(ids) &&
    ids.length <= 100 &&
    ids.every((id) => typeof id === 'string' && id.length <= 128 && id.trim().length > 0)
  )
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
    rules.safeParse(config.rules).success
  )
}

// Validate once when simulating thousands of users against the same immutable snapshot.
export function prepare(input: Input, timestamp = new Date().toISOString()) {
  const { flagKey, environmentId, environment } = input
  const config =
    input.configuration && validSettings(input.configuration) ? input.configuration : null
  return (userId: string): Decision => {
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
    if (!config || typeof userId !== 'string' || !userId.trim() || userId.length > 128)
      return fallback()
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

    const match = firstMatch(config.rules, input.attributes ?? {})
    if (match !== null) return { ...decide('TARGETING_RULE', match), value: match }
    try {
      const bucket = bucketFor(flagKey, environmentId, userId)
      return decide('PERCENTAGE_ROLLOUT', inRollout(bucket, percentage), bucket)
    } catch (error) {
      if (error instanceof TypeError || error instanceof RangeError) return fallback()
      throw error
    }
  }
}
export function evaluate(input: Input, timestamp?: string): Decision {
  return prepare(input, timestamp)(input.userId)
}
