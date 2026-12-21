import mongoose, { type Model, type Types } from 'mongoose'
import { configurationSchema, type Configuration } from './configuration.js'

export interface FlagDocument {
  _id: Types.ObjectId
  project: Types.ObjectId
  key: string
  name: string
  description: string
  tags: string[]
  configurations: Configuration[]
  version: number
  archived: boolean
  createdAt: Date
  updatedAt: Date
}

export interface FlagModel extends Model<FlagDocument> {
  findByProjectKey(projectId: Types.ObjectId, key: string): Promise<FlagDocument | null>
}

export const flagSchema = new mongoose.Schema<FlagDocument, FlagModel>(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    key: { type: String, required: true, trim: true, immutable: true, minlength: 1, maxlength: 80 },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
    tags: { type: [String], default: [] },
    configurations: {
      type: [configurationSchema],
      validate: (rows: Configuration[]) =>
        rows.length > 0 && new Set(rows.map((row) => String(row.environment))).size === rows.length,
    },
    version: { type: Number, required: true, default: 1, min: 1 },
    archived: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
)

flagSchema.index({ project: 1, key: 1 }, { unique: true })
flagSchema.index({ project: 1, archived: 1, createdAt: -1, _id: -1 })
flagSchema.index({ project: 1, archived: 1, name: 1, _id: 1 })

flagSchema.statics.findByProjectKey = async function (this: FlagModel, projectId, key) {
  return this.findOne({ project: projectId, key, archived: false }).lean()
}
