import type { GetModels } from '../models/index.js'
import { environment, readProject, type Scope } from '../storage/scope.js'

export async function listAudit(
  getModels: GetModels,
  scope: Scope,
  page: number,
  limit: number,
  environmentId?: string,
) {
  const ctx = await readProject(getModels, scope)
  const env = environmentId ? environment(ctx, environmentId) : null
  const filter = { projectId: ctx.project._id, ...(env && { environmentId: env._id }) }
  const { Audit } = ctx.models
  const [rows, total] = await Promise.all([
    Audit.find(filter)
      .sort({ timestamp: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Audit.countDocuments(filter),
  ])
  return { items: rows.map(({ _id, ...entry }) => ({ id: _id, ...entry })), page, limit, total }
}
