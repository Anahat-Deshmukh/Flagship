import { Types, type ClientSession } from 'mongoose'
import { ApiError } from '../middleware/errors.js'
import type { GetModels, Models } from '../models/index.js'
import type { ProjectDocument } from '../models/project.js'

export interface Scope {
  ownerId: string
  projectId: string
}

export type ReadContext = {
  models: Models
  project: ProjectDocument
}
export type WriteContext = ReadContext & { session: ClientSession }

function missing() {
  return new ApiError(404, 'PROJECT_NOT_FOUND', 'Project not found.')
}

export async function readProject(getModels: GetModels, scope: Scope): Promise<ReadContext> {
  const models = await getModels()
  const project = await models.Project.findOwned(
    new Types.ObjectId(scope.ownerId),
    new Types.ObjectId(scope.projectId),
  )
  if (!project) throw missing()
  return { models, project }
}

export async function writeProject<T>(
  getModels: GetModels,
  scope: Scope,
  write: (ctx: WriteContext) => Promise<T>,
) {
  const models = await getModels()
  return models.connection.transaction(async (session) => {
    // Serialize against archive and environment creation without invalidating unrelated project edits.
    const project = await models.Project.findOneAndUpdate(
      { _id: scope.projectId, owner: scope.ownerId, archived: false },
      { $inc: { releaseRevision: 1 } },
      { session, returnDocument: 'after', timestamps: false },
    ).lean()
    if (!project) throw missing()
    return write({ models, project, session })
  })
}

export function environment(ctx: ReadContext, id: string) {
  const env = ctx.project.environments.find((e) => e._id.equals(id))
  if (!env) throw new ApiError(404, 'ENVIRONMENT_NOT_FOUND', 'Environment not found.')
  return env
}

export function writableEnvironment(ctx: WriteContext, id: string, confirmed?: boolean) {
  const env = environment(ctx, id)
  if (env.key === 'production' && !confirmed) {
    throw new ApiError(409, 'CONFIRM_PRODUCTION', 'Confirm the production change.')
  }
  return env
}

interface Event {
  action: string
  resource: string
  environmentId?: Types.ObjectId
  before?: object
  after?: object
}

export async function record({ models, project, session }: WriteContext, event: Event) {
  await new models.Audit({
    actor: project.owner,
    projectId: project._id,
    environmentId: event.environmentId,
    action: event.action,
    resource: event.resource,
    beforeValue: event.before,
    afterValue: event.after,
  }).save({ session })
}
