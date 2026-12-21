import { Schema, type InferSchemaType } from 'mongoose'
import { isRolloutPercentage } from '../engine/rollout.js'

import { rules, type Rule } from '../engine/targeting.js'

// A configuration belongs to exactly one embedded project environment.
const snapshotSchema = new Schema(
  {
    environment: { type: Schema.Types.ObjectId, required: true },
    enabled: { type: Boolean, required: true, default: false },
    rollout: { type: Number, required: true, default: 100, min: 0, max: 100 },
    onValue: { type: Boolean, required: true, default: true },
    offValue: { type: Boolean, required: true, default: false },
    fallbackValue: { type: Boolean, required: true, default: false },
    // Zod validates the heterogeneous operands without Mongoose string or boolean casting.
    rules: {
      type: Schema.Types.Mixed,
      default: () => [],
      required: true,
      validate: (value: unknown) => rules.safeParse(value).success,
    },
    allowlist: { type: [String], default: [] },
    blocklist: { type: [String], default: [] },
    version: { type: Number, required: true, default: 1, min: 1 },
  },
  { _id: false },
)
// Preserve exact legacy percentages in history so an owner can repair them in a new version.
export const configurationSchema = snapshotSchema.clone()
configurationSchema.path('rollout').validate(isRolloutPercentage, 'Invalid rollout precision')
export type Configuration = Omit<InferSchemaType<typeof configurationSchema>, 'rules'> & {
  rules: Rule[]
}

// Archive the previous snapshot in the same transaction that advances the live one.
export const versionSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, immutable: true },
    flag: { type: Schema.Types.ObjectId, ref: 'Flag', required: true, immutable: true },
    snapshot: { type: snapshotSchema, required: true, immutable: true },
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    supersededAt: { type: Date, default: Date.now, required: true, immutable: true },
  },
  { versionKey: false },
)

versionSchema.index(
  { project: 1, flag: 1, 'snapshot.environment': 1, 'snapshot.version': -1 },
  { unique: true },
)
