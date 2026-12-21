import { createHash } from 'node:crypto'
import type { Types } from 'mongoose'
import type { GetModels } from '../models/index.js'
import { ApiError } from './errors.js'

export type EvaluationScope = {
  project: Types.ObjectId
  environment: Types.ObjectId
  keyId: Types.ObjectId
  label: string
  demo: boolean
}
export async function authenticate(
  models: GetModels,
  authorization?: string,
): Promise<EvaluationScope> {
  const denied = () => new ApiError(401, 'INVALID_KEY', 'A valid environment key is required.')
  const token = /^Bearer (fs_env_[A-Za-z0-9_-]{43})$/i.exec(authorization ?? '')?.[1]
  if (!token) throw denied()
  const digest = createHash('sha256').update(token).digest('hex')
  const { ApiKey, Project } = await models()
  const key = await ApiKey.findOne({ digest, revokedAt: null })
    .select('project environment demo')
    .lean()
  if (!key) throw denied()
  const project = await Project.findOne({
    _id: key.project,
    archived: false,
    'environments._id': key.environment,
  })
    .select('environments')
    .lean()
  const env = project?.environments.find((e) => e._id.equals(key.environment))
  if (!env) throw denied()
  return {
    project: key.project,
    environment: key.environment,
    keyId: key._id,
    label: env.key,
    demo: key.demo === true,
  }
}
