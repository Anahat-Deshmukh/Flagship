import mongoose, { type Document, type Model, type Types } from 'mongoose'

export interface FlagDocument extends Document {
  project: Types.ObjectId
  environment: Types.ObjectId
  key: string
  name: string
  description: string
  enabled: boolean
  rollout: number
  onValue: boolean
  offValue: boolean
  version: number
  archived: boolean
  createdAt: Date
  updatedAt: Date
}

export interface FlagModel extends Model<FlagDocument> {
  findByProjectKey(projectId: Types.ObjectId, key: string): Promise<FlagDocument[]>
  findByEnvironment(
    environmentId: Types.ObjectId,
    page: number,
    limit: number,
  ): Promise<{ items: FlagDocument[]; total: number }>
}

const flagSchema = new mongoose.Schema<FlagDocument, FlagModel>(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    environment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Environment',
      required: true,
      index: true,
    },
    key: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    description: { type: String, trim: true, default: '' },
    enabled: { type: Boolean, required: true, default: true },
    rollout: { type: Number, required: true, default: 0, min: 0, max: 100 },
    onValue: { type: Boolean, required: true, default: true },
    offValue: { type: Boolean, required: true, default: false },
    version: { type: Number, required: true, default: 1, min: 1 },
    archived: { type: Boolean, required: true, default: false },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
)

flagSchema.index({ project: 1, key: 1 }, { unique: true })
flagSchema.index({ environment: 1, key: 1 })
flagSchema.index({ project: 1, key: 1, archived: 1 })
flagSchema.index({ environment: 1, archived: 1 })

flagSchema.statics.findByProjectKey = async function (this: FlagModel, projectId, key) {
  return this.find({ project: projectId, key }).lean<FlagDocument[]>()
}

flagSchema.statics.findByEnvironment = async function (
  this: FlagModel,
  environmentId,
  page,
  limit,
) {
  const skip = (page - 1) * limit
  const [items, total] = await Promise.all([
    this.find({ environment: environmentId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean<FlagDocument[]>(),
    this.countDocuments({ environment: environmentId }),
  ])
  return { items, total }
}

export const Flag = mongoose.model<FlagDocument, FlagModel>('Flag', flagSchema)
