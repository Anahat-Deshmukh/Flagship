import mongoose, { type Types } from 'mongoose'

export interface AuditRecord {
  actor: Types.ObjectId
  action: string
  projectId: Types.ObjectId
  environmentId: Types.ObjectId | null
  resource: string
  beforeValue: object | null
  afterValue: object | null
  timestamp: Date
}

export const auditSchema = new mongoose.Schema<AuditRecord>(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    environmentId: { type: mongoose.Schema.Types.ObjectId, default: null },
    resource: { type: String, required: true },
    beforeValue: { type: mongoose.Schema.Types.Mixed, default: null },
    afterValue: { type: mongoose.Schema.Types.Mixed, default: null },
    timestamp: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false },
)

auditSchema.index({ projectId: 1, timestamp: -1, _id: -1 })
auditSchema.index({ projectId: 1, environmentId: 1, timestamp: -1, _id: -1 })
