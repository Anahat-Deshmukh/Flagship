import { createHash } from 'node:crypto'
import type { Rollout } from './contracts.js'

const BUCKET_COUNT = 10_000
const BUCKETS_PER_PERCENT = BUCKET_COUNT / 100

/** Use the resolved environment ID. Changing the label or percentage must never move a user. */
export const bucketFor: Rollout['bucketFor'] = (flagKey, environmentId, userId) => {
  const identity = [flagKey, environmentId, userId]
  for (const id of identity) {
    if (typeof id !== 'string' || id.trim().length === 0) {
      throw new TypeError('Rollout identifiers must be non-blank strings')
    }
  }

  // The UTF-8 JSON array preserves field boundaries, case and whitespace even for opaque IDs.
  const digest = createHash('sha256').update(JSON.stringify(identity), 'utf8').digest()
  // Keep all 64 bits of the big-endian prefix until the remainder is safe to convert.
  return Number(digest.readBigUInt64BE(0) % BigInt(BUCKET_COUNT))
}

/** Invalid input throws so the evaluator can use its fallback instead of choosing the off value. */
export const inRollout: Rollout['inRollout'] = (bucket, percentage) => {
  if (!Number.isInteger(bucket) || bucket < 0 || bucket >= BUCKET_COUNT) {
    throw new RangeError('Rollout bucket must be an integer from 0 to 9999')
  }
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    throw new RangeError('Rollout percentage must be a finite number from 0 to 100')
  }

  // Round away floating-point noise (e.g. 0.29 * 100), then reject any loss of precision.
  const threshold = Math.round(percentage * BUCKETS_PER_PERCENT)
  if (threshold / BUCKETS_PER_PERCENT !== percentage) {
    throw new RangeError('Rollout percentage must have at most two decimal places')
  }
  return bucket < threshold
}
