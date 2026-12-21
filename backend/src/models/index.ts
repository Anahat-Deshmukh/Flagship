import type { Connection } from 'mongoose'
import { metricSchema, securitySchema } from './operations.js'
import { apiKeySchema } from './api-key.js'
import { auditSchema } from './audit.js'
import { versionSchema } from './configuration.js'
import { flagSchema, type FlagDocument, type FlagModel } from './flag.js'
import { projectSchema, type ProjectDocument, type ProjectModel } from './project.js'
import { userSchema, type UserDocument, type UserModel } from './user.js'

// Scope models to the cached connection, including when using a disposable database.
export async function initializeModels(connection: Connection) {
  const models = {
    User: connection.model<UserDocument, UserModel>('User', userSchema),
    Project: connection.model<ProjectDocument, ProjectModel>('Project', projectSchema),
    Flag: connection.model<FlagDocument, FlagModel>('Flag', flagSchema),
    FlagVersion: connection.model('FlagVersion', versionSchema),
    ApiKey: connection.model('ApiKey', apiKeySchema),
    Metric: connection.model('Metric', metricSchema),
    Security: connection.model('Security', securitySchema),
    Audit: connection.model('Audit', auditSchema),
  }
  await Promise.all(Object.values(models).map((model) => model.init()))
  return { ...models, connection }
}

export type Models = Awaited<ReturnType<typeof initializeModels>>
export type GetModels = () => Promise<Models>
