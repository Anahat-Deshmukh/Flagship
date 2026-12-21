import { Schema } from 'mongoose'

export const apiKeySchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, immutable: true },
    environment: { type: Schema.Types.ObjectId, required: true, immutable: true },
    demo: { type: Boolean, default: false, immutable: true },
    name: { type: String, trim: true, required: true, maxlength: 80 },
    prefix: { type: String, required: true, immutable: true },
    digest: {
      type: String,
      required: true,
      select: false,
      immutable: true,
      match: /^[a-f0-9]{64}$/,
    },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
)

apiKeySchema.index({ digest: 1 }, { unique: true })
apiKeySchema.index({ project: 1, environment: 1, createdAt: -1, _id: -1 })
