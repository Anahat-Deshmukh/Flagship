import mongoose, { type Document, type Model, type Types } from 'mongoose'

export interface AuditRecord extends Document {
  actor: string
  action: string
  projectId: Types.ObjectId
  environmentId: Types.ObjectId | null
  resource: string
  beforeValue: unknown[]
  afterValue: unknown[]
  timestamp: Date
}

export type AuditModel = Model<AuditRecord>

const auditSchema = new mongoose.Schema<AuditRecord>(
  {
    actor: { type: String, required: true },
    action: { type: String, required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
    environmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Environment' },
    resource: { type: String, required: true },
    beforeValue: { type: Array, default: [] },
    afterValue: { type: Array, default: [] },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: { createdAt: 'createdAt' } },
)

auditSchema.index({ actor: 1, projectId: 1 })
auditSchema.index({ projectId: 1, actor: 1 })

export const Audit = mongoose.model<AuditRecord, AuditModel>('Audit', auditSchema)
