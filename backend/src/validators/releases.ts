import { z } from 'zod'
import { isRolloutPercentage } from '../engine/rollout.js'
import { rules, attributes } from '../engine/targeting.js'
import { objectId, pagination, projectParams } from './management.js'

export const flagParams = projectParams.extend({ flagId: objectId })
export const configurationParams = flagParams.extend({ environmentId: objectId })
export const keyParams = projectParams.extend({ environmentId: objectId })
export const issuedKeyParams = keyParams.extend({ keyId: objectId })
export const auditQuery = pagination.extend({ environmentId: objectId.optional() })
const tag = z.string().trim().min(1).max(32).toLowerCase()
const toggle = z.enum(['true', 'false']).transform((value) => value === 'true')
export const flagQuery = pagination
  .extend({
    environmentId: objectId.optional(),
    enabled: toggle.optional(),
    archived: toggle.default(false),
    tag: tag.optional(),
    q: z.string().trim().max(80).optional(),
    sort: z.enum(['newest', 'oldest', 'name']).default('newest'),
  })
  .refine((input) => input.enabled === undefined || input.environmentId !== undefined, {
    path: ['environmentId'],
  })

const name = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[^\p{Cc}]+$/u)
const version = z.int().positive()
const metadata = z.strictObject({
  name,
  description: z.string().trim().max(1000),
  tags: z
    .array(tag)
    .max(12)
    .transform((tags) => [...new Set(tags)]),
})
export const flagDraft = metadata.extend({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .max(80)
    .regex(/^[a-z][a-z0-9]*(?:[-._][a-z0-9]+)*$/),
  description: metadata.shape.description.default(''),
  tags: metadata.shape.tags.default([]),
})
export const flagEdit = metadata
  .partial()
  .extend({ version })
  .refine((input) => Object.keys(input).length > 1)
export const confirmation = z.strictObject({ confirmProduction: z.boolean().optional() })
export const flagState = confirmation.extend({ version })
// Preserve the exact user ID used in bucketing. Reject whitespace-only input without trimming it.
export const userId = z
  .string()
  .max(128)
  .refine((id) => id.trim().length > 0)
const rollout = z.number().refine(isRolloutPercentage)
export const preview = z.strictObject({
  userId,
  attributes: attributes.optional(),
  sampleSize: z.union([z.literal(100), z.literal(1000), z.literal(10000)]).optional(),
  rollout: rollout.optional(),
  defaultValue: z.boolean().optional(),
})
const ids = z.array(userId).max(100)
const users = ids.transform((values) => [...new Set(values)])

// Read lean documents before Mongoose can cast values or fill missing fields on write.
// Only a missing rules field gets the legacy empty default.
export const storedSettings = z.object({
  version,
  enabled: z.boolean(),
  rollout: z.number().min(0).max(100), // History preserves legacy precision.
  onValue: z.boolean(),
  offValue: z.boolean(),
  fallbackValue: z.boolean(),
  allowlist: ids,
  blocklist: ids,
  rules: rules.default([]),
})

export const configurationEdit = flagState
  .extend({
    enabled: z.boolean().optional(),
    rollout: rollout.optional(),
    onValue: z.boolean().optional(),
    offValue: z.boolean().optional(),
    fallbackValue: z.boolean().optional(),
    allowlist: users.optional(),
    blocklist: users.optional(),
    rules: rules.optional(),
  })
  .refine((input) => Object.keys(input).some((k) => k !== 'version' && k !== 'confirmProduction'))
export const rollback = flagState.extend({ targetVersion: version })
export const keyDraft = confirmation.extend({ name: name.max(80) })
