import mongoose, { type Document, type Model, type Types } from 'mongoose'

export interface EnvironmentDocument extends Document {
  name: string
  key: string
}

export interface ProjectDocument extends Document {
  name: string
  description: string
  owner: Types.ObjectId
  version: number
  archived: boolean
  environments: EnvironmentDocument[]
  createdAt: Date
  updatedAt: Date
}

export interface ProjectModel extends Model<ProjectDocument> {
  listActive(
    ownerId: Types.ObjectId,
    page: number,
    limit: number,
  ): Promise<{ items: ProjectDocument[]; total: number }>
  findOwned(ownerId: Types.ObjectId, projectId: Types.ObjectId): Promise<ProjectDocument | null>
  applyChange(
    projectId: Types.ObjectId,
    ownerId: Types.ObjectId,
    expectedVersion: number,
    update: Record<string, unknown>,
  ): Promise<ProjectDocument | null>
}

const environmentSchema = new mongoose.Schema<EnvironmentDocument>(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
    key: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 1,
      maxlength: 48,
      match: /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/,
    },
  },
  { _id: false },
)

const projectSchema = new mongoose.Schema<ProjectDocument, ProjectModel>(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    description: { type: String, trim: true, default: '' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    version: { type: Number, required: true, default: 1, min: 1 },
    archived: { type: Boolean, required: true, default: false },
    environments: [environmentSchema],
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
)

projectSchema.index({ owner: 1, archived: 1 })
projectSchema.index({ owner: 1, name: 1 })
projectSchema.index({ 'environments.key': 1, owner: 1 })

projectSchema.statics.listActive = async function (this: ProjectModel, ownerId, page, limit) {
  const skip = (page - 1) * limit
  const [items, total] = await Promise.all([
    this.find({ owner: ownerId, archived: false })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean<ProjectDocument[]>(),
    this.countDocuments({ owner: ownerId, archived: false }),
  ])
  return { items, total }
}

projectSchema.statics.findOwned = async function (this: ProjectModel, ownerId, projectId) {
  return this.findOne({ _id: projectId, owner: ownerId }).lean<ProjectDocument | null>()
}

projectSchema.statics.applyChange = async function (
  this: ProjectModel,
  projectId,
  ownerId,
  expectedVersion,
  update,
) {
  return this.findOneAndUpdate(
    { _id: projectId, owner: ownerId, version: expectedVersion },
    { ...update, $inc: { version: 1 } },
    { new: true, lean: true },
  ).exec() as Promise<ProjectDocument | null>
}

export const Project = mongoose.model<ProjectDocument, ProjectModel>('Project', projectSchema)
export const Environment = mongoose.model<EnvironmentDocument>('Environment', environmentSchema)
