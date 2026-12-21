import { createHash, createHmac } from 'node:crypto'
import { Types } from 'mongoose'
import { createClient } from '@flagship/sdk'
import type { Env } from '../config/env.js'
import type { GetModels } from '../models/index.js'
import { ApiError } from '../middleware/errors.js'
import { projectView, duplicateKey } from '../storage/management.js'
import {
  readProject,
  record,
  writeProject,
  type Scope,
  type WriteContext,
} from '../storage/scope.js'
import { demoKeys } from './evaluation.js'

export const shoppers = {
  mia: { userId: 'mia', attributes: { plan: 'free', country: 'IN', beta: false } },
  theo: { userId: 'theo', attributes: { plan: 'pro', country: 'GB', beta: true } },
  june: { userId: 'june', attributes: { plan: 'free', country: 'US', beta: true } },
}
function credential(secret: string, id: Types.ObjectId) {
  return (
    'fs_env_' +
    createHmac('sha256', secret)
      .update('flagship:demo:v1:' + id)
      .digest('base64url')
  )
}
function development(project: WriteContext['project']) {
  const env = project.environments.find((e) => e.key === 'development')
  if (!project.demo || !env) throw new ApiError(404, 'NO_DEMO', 'Store project not found.')
  return env._id
}

async function connect(ctx: WriteContext, secret: string) {
  const environment = development(ctx.project)
  const project = ctx.project._id
  const name = 'Orbit Store bridge'
  const _id = new Types.ObjectId()
  const raw = credential(secret, _id)
  const prefix = raw.slice(0, 15)
  const digest = createHash('sha256').update(raw).digest('hex')
  const old = await ctx.models.ApiKey.findOneAndUpdate(
    { project, environment, demo: true, revokedAt: null },
    { $set: { revokedAt: new Date() } },
    { session: ctx.session },
  ).lean()
  await new ctx.models.ApiKey({ _id, digest, name, prefix, demo: true, environment, project }).save(
    { session: ctx.session },
  )
  await record(ctx, {
    action: old ? 'key.rotated' : 'key.created',
    environmentId: environment,
    resource: _id.toString(),
    before: old ? { id: old._id, prefix: old.prefix } : undefined,
    after: { name, prefix },
  })
}

export async function createDemo(models: GetModels, ownerId: string, secret: string) {
  const db = await models()
  const owner = new Types.ObjectId(ownerId)
  const lookup = () => db.Project.findOne({ owner, demo: true, archived: false }).lean()
  const existing = await lookup()
  if (existing) return projectView(existing)
  try {
    return await db.connection.transaction(async (session) => {
      const project = (
        await new db.Project({
          name: 'Orbit Store',
          owner,
          demo: true,
          description: 'A live store connected to Development.',
          environments: ['Development', 'Staging', 'Production'].map((name) => ({
            name,
            key: name.toLowerCase(),
          })),
        }).save({ session })
      ).toObject()
      const ctx = { models: db, project, session }
      const names = ['Dark promotion', 'New checkout', 'Beta search', 'Premium reports']
      for (const [index, key] of demoKeys.entries()) {
        const rules =
          key === 'premium-reports'
            ? [{ attribute: 'plan', operator: 'equals', operand: 'pro', value: true }]
            : key === 'beta-search'
              ? [{ attribute: 'beta', operator: 'equals', operand: true, value: true }]
              : []
        const flag = await new db.Flag({
          project: project._id,
          name: names[index],
          key,
          tags: ['store'],
          configurations: project.environments.map((e) =>
            e.key === 'development'
              ? { environment: e._id, enabled: index !== 1, rollout: rules.length ? 0 : 100, rules }
              : { environment: e._id },
          ),
        }).save({ session })
        await record(ctx, {
          action: 'flag.created',
          resource: flag.id,
          after: { name: flag.name, key },
        })
      }
      await connect(ctx, secret)
      return projectView(project)
    })
  } catch (e) {
    if (duplicateKey(e)) {
      const winner = await lookup()
      if (winner) return projectView(winner)
    }
    throw e
  }
}
export function reconnect(models: GetModels, scope: Scope, secret: string) {
  return writeProject(models, scope, (ctx) => connect(ctx, secret))
}
export async function storefront(
  models: GetModels,
  scope: Scope,
  env: Env,
  shopper: keyof typeof shoppers,
) {
  const ctx = await readProject(models, scope)
  const environment = development(ctx.project)
  const key = await ctx.models.ApiKey.findOne({
    project: ctx.project._id,
    environment,
    demo: true,
    revokedAt: null,
  })
    .select('_id')
    .lean()
  if (!key) throw new ApiError(409, 'STORE_DISCONNECTED', 'Reconnect the store to issue a new key.')
  const baseUrl = env.NODE_ENV === 'production' ? env.CLIENT_URL : 'http://127.0.0.1:' + env.PORT
  const client = createClient({
    apiKey: credential(env.JWT_SECRET, key._id),
    baseUrl,
    timeoutMs: 6500,
  })
  try {
    const flags = await client.decisions(shoppers[shopper])
    return { flags, context: shoppers[shopper] }
  } catch {
    throw new ApiError(
      502,
      'STORE_UNAVAILABLE',
      'Store evaluation failed. Check API access or reconnect the store.',
    )
  }
}
