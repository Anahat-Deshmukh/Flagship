import mongoose, { type ClientSession, type Model, type Types } from 'mongoose'

import type { ProjectChange } from '../contracts/management.js'

export interface EnvironmentDocument {
  _id: Types.ObjectId
  name: string
  key: string
}

export interface ProjectDocument {
  _id: Types.ObjectId
  name: string
  description: string
  owner: Types.ObjectId
  version: number
  demo?: boolean
  releaseRevision: number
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
    change: ProjectChange,
    session: ClientSession,
  ): Promise<ProjectDocument | null>
}

const environmentSchema = new mongoose.Schema<EnvironmentDocument>({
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
})

export const projectSchema = new mongoose.Schema<ProjectDocument, ProjectModel>(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    version: { type: Number, required: true, default: 1, min: 1 },
    archived: { type: Boolean, required: true, default: false },
    demo: { type: Boolean, immutable: true },
    releaseRevision: { type: Number, default: 0 },
    environments: {
      type: [environmentSchema],
      validate: (rows: EnvironmentDocument[]) =>
        rows.length > 0 && new Set(rows.map((e) => e.key)).size === rows.length,
    },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } },
)

projectSchema.index(
  { owner: 1, demo: 1 },
  { unique: true, partialFilterExpression: { demo: true, archived: false } },
)
projectSchema.index({ owner: 1, archived: 1, createdAt: -1, _id: -1 })

projectSchema.statics.listActive = async function (this: ProjectModel, ownerId, page, limit) {
  const skip = (page - 1) * limit
  const [items, total] = await Promise.all([
    this.find({ owner: ownerId, archived: false })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    this.countDocuments({ owner: ownerId, archived: false }),
  ])
  return { items, total }
}

projectSchema.statics.findOwned = async function (this: ProjectModel, ownerId, projectId) {
  return this.findOne({ _id: projectId, owner: ownerId, archived: false }).lean()
}

projectSchema.statics.applyChange = async function (
  this: ProjectModel,
  projectId,
  ownerId,
  expectedVersion,
  change,
  session,
) {
  const adding = change.type === 'addEnvironment'
  return this.findOneAndUpdate(
    {
      _id: projectId,
      owner: ownerId,
      archived: false,
      version: expectedVersion,
      ...(adding && { 'environments.key': { $ne: change.environment.key } }),
    },
    {
      ...(adding
        ? { $push: { environments: change.environment } }
        : { $set: change.type === 'edit' ? change.fields : { archived: true } }),
      $inc: { version: 1 },
    },
    { returnDocument: 'after', session, runValidators: true },
  ).lean()
}
