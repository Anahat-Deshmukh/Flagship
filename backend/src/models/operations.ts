import { Schema } from 'mongoose'

const ref = { type: Schema.Types.ObjectId, required: true }
export const metricSchema = new Schema(
  {
    project: ref,
    environment: ref,
    day: { type: Date, required: true },
    enabled: { type: Number, default: 0 },
    disabled: { type: Number, default: 0 },
  },
  { versionKey: false },
)
metricSchema.index({ project: 1, environment: 1, day: 1 }, { unique: true })
metricSchema.index({ day: 1 }, { expireAfterSeconds: 30 * 86400 })

// Revocations and login counters use disjoint, non-identifying document IDs.
export const securitySchema = new Schema(
  {
    _id: { type: String, required: true },
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
)
securitySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
