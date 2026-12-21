import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import { it, expect, afterAll, beforeAll } from 'vitest'
import app, { database, env } from '../src/index.js'
import { createApp } from '../src/app.js'
import { createClient } from '@flagship/sdk'

if (env.NODE_ENV !== 'test' || !env.MONGODB_URI.includes('/flagship_test_'))
  throw Error('Disposable database required')
const server = app.listen(env.PORT, '127.0.0.1')
beforeAll(async () => {
  if (!server.listening) await once(server, 'listening')
  await database.ping()
})
afterAll(async () => {
  server.close()
  await database.close()
})
const origin = env.CLIENT_URL
const agent = () => request.agent(app).set('Origin', origin).set('X-Flagship-Client', 'web')
const api = '/api/manage'
const projects = api + '/projects'
const password = randomBytes(18).toString('hex')
const credentials = () => ({
  name: 'Tester',
  email: randomBytes(8).toString('hex') + '@example.org',
  password,
})
const evaluate = '/api/v1/evaluate'
const context = { userId: 'visitor', attributes: { plan: 'pro' } }
const input = { ...context, flagKey: 'checkout' }
const evaluateWith = (secret: string, bulk = false, body: unknown = bulk ? context : input) =>
  request(app)
    .post(evaluate + (bulk ? '/all' : ''))
    .set('Authorization', 'Bearer ' + secret)
    .send(body as object)

it('rejects foreign writes and invalid sessions, revokes logout across instances', async () => {
  const client = agent()
  const { name, email } = credentials()
  const result = await client
    .post(api + '/auth/register')
    .send({ name, email, password })
    .expect(201)
  const cookie = String(result.headers['set-cookie']?.[0]).split(';')[0]!
  expect(result.headers['set-cookie']?.[0]).toContain('HttpOnly')
  expect(result.body.account.passwordHash).toBeUndefined()
  const clone = createApp(env, database)
  await request(clone).get(projects).set('Cookie', cookie).expect(200)
  await client
    .post(api + '/auth/register')
    .send({ name, email: email.toUpperCase(), password })
    .expect(409)
  await client
    .patch(api + '/account')
    .send({ name: 'Renamed' })
    .expect(200)
  await client
    .post(projects)
    .set('Origin', 'https://invalid.example')
    .send({ name: 'test' })
    .expect(403)
  await client
    .post(api + '/auth/logout')
    .send({})
    .expect(204)
  await request(clone).get(projects).set('Cookie', cookie).expect(401)
  await client.get(projects).expect(401)
  await client
    .post(api + '/auth/login')
    .send({ email, password: password + 'x' })
    .expect(401)
  await client
    .post(api + '/auth/login')
    .send({ email, password })
    .expect(200)
  const expired = jwt.sign({ sub: result.body.account.id, jti: 'test' }, env.JWT_SECRET, {
    expiresIn: -10,
    issuer: 'flagship',
    audience: 'flagship-management',
  })
  await request(app)
    .get(projects)
    .set('Cookie', 'flagship-session=' + expired)
    .expect(401)
})

it('binds keys to one environment, persists targeting and counts only real decisions', async () => {
  const owner = agent(),
    other = agent()
  for (const client of [owner, other])
    await client
      .post(api + '/auth/register')
      .send(credentials())
      .expect(201)
  const project = (await owner.post(projects).send({ name: 'Web' }).expect(201)).body.project
  const root = projects + '/' + project.id
  const [dev, stage, prod] = project.environments
  expect(new Set([dev.id, stage.id, prod.id]).size).toBe(3)
  await other.get(root).expect(404)
  await owner.patch(root).send({ name: 'Web 2', version: 1 }).expect(200)
  await owner.patch(root).send({ name: 'Old', version: 1 }).expect(409)
  const flags = root + '/flags'
  const create = () => owner.post(flags).send({ key: input.flagKey, name: 'Checkout' })
  const pair = await Promise.all([create(), create()])
  expect(pair.map((r) => r.status).sort()).toEqual([201, 409])
  const item = flags + '/' + pair.find((r) => r.status === 201)!.body.flag.id
  const cfg = item + '/environments/' + dev.id
  const stageCfg = item + '/environments/' + stage.id
  await owner.patch(item).send({ name: 'Updated', version: 1 }).expect(200)
  await other.get(item).expect(404)
  await other.patch(cfg).send({ version: 1, enabled: true }).expect(404)
  await owner
    .patch(item + '/environments/' + prod.id)
    .send({ enabled: true, version: 1 })
    .expect(409)
  const rule = { attribute: 'plan', operator: 'equals', operand: 'pro', value: true }
  const invalid = await owner
    .patch(cfg)
    .send({ version: 1, rules: [{ ...rule, attribute: 'constructor' }] })
    .expect(400)
  expect(invalid.body.error.fields).toContain('rules.0.attribute')
  await owner
    .patch(cfg)
    .send({ version: 1, enabled: true, rollout: 0, rules: [rule] })
    .expect(200)
  await owner.patch(cfg).send({ version: 1, enabled: false }).expect(409)
  const preview = await owner
    .post(cfg + '/preview')
    .send({ ...context, sampleSize: 10000 })
    .expect(200)
  expect(preview.body).toMatchObject({
    simulated: true,
    value: true,
    reason: 'TARGETING_RULE',
    distribution: { enabled: 10000 },
  })
  expect(
    (
      await owner
        .post(stageCfg + '/preview')
        .send(context)
        .expect(200)
    ).body.reason,
  ).toBe('DISABLED')
  const devRoot = root + '/environments/' + dev.id
  const keys = devRoot + '/keys'
  const stats = async () => (await owner.get(devRoot + '/overview').expect(200)).body.days.at(-1)
  expect(await stats()).toMatchObject({ enabled: 0, disabled: 0 })
  const issued = (await owner.post(keys).send({ name: 'Integration' }).expect(201)).body
  const key = issued.secret
  const client = createClient({ apiKey: key, baseUrl: 'http://127.0.0.1:' + env.PORT })
  expect(await client.isEnabled(input.flagKey, context)).toBe(true)
  expect(await client.evaluateAll(context)).toEqual({ checkout: true })
  expect(await stats()).toMatchObject({ enabled: 2, disabled: 0 })
  const stageKey = (
    await owner
      .post(root + '/environments/' + stage.id + '/keys')
      .send({ name: 'Staging' })
      .expect(201)
  ).body.secret
  expect((await evaluateWith(stageKey).expect(200)).body).toMatchObject({
    value: false,
    environment: 'staging',
  })
  for (const bulk of [true, false]) {
    await request(app)
      .post(evaluate + (bulk ? '/all' : ''))
      .send(context)
      .expect(401)
    await evaluateWith('bad', bulk).expect(401)
    await evaluateWith(key, bulk, { ...(bulk ? context : input), environmentId: stage.id }).expect(
      400,
    )
    await evaluateWith(key, bulk, { ...(bulk ? context : input), projectId: project.id }).expect(
      400,
    )
  }
  await evaluateWith(key, false, { ...input, attributes: JSON.parse('{"__proto__":true}') }).expect(
    400,
  )
  await request(app)
    .get(root)
    .set('Authorization', 'Bearer ' + key)
    .expect(401)
  const { ApiKey, Metric, Flag, Audit, FlagVersion } = await database.models()
  const stored = await ApiKey.findById(issued.key.id).select('+digest').lean()
  expect(stored?.digest).toHaveLength(64)
  expect(JSON.stringify(stored)).not.toContain(key)
  expect(JSON.stringify(await Metric.find({ project: project.id }).lean())).not.toContain(
    context.userId,
  )
  const auditCount = await Audit.countDocuments({ projectId: project.id })
  await owner.patch(cfg).send({ version: 2, rules: [] }).expect(200)
  expect((await evaluateWith(key)).body.value).toBe(false)
  await owner
    .post(cfg + '/rollback')
    .send({ version: 3, targetVersion: 2 })
    .expect(200)
  const h = (await owner.get(cfg + '/history')).body
  expect(h.current).toMatchObject({ rules: [rule], version: 4 })
  expect(h.items.map((i: { version: number }) => i.version)).toEqual([3, 2, 1])
  expect(await Audit.countDocuments({ projectId: project.id })).toBe(auditCount + 2)
  await other
    .post(keys + '/' + issued.key.id + '/revoke')
    .send({})
    .expect(404)
  await owner
    .post(root + '/environments/' + stage.id + '/keys/' + issued.key.id + '/revoke')
    .send({})
    .expect(404)
  const replacement = (
    await owner
      .post(keys + '/' + issued.key.id + '/rotate')
      .send({})
      .expect(201)
  ).body
  for (const bulk of [true, false]) await evaluateWith(key, bulk).expect(401)
  await owner
    .post(item + '/archive')
    .send({ version: 2 })
    .expect(200)
  expect((await evaluateWith(replacement.secret)).body.reason).toBe('FALLBACK')
  expect((await evaluateWith(replacement.secret, true)).body.flags).toEqual([])
  await owner
    .post(root + '/environments')
    .send({ key: 'qa', name: 'QA', version: 2 })
    .expect(201)
  expect(
    (
      await owner
        .post(item + '/restore')
        .send({ version: 3 })
        .expect(200)
    ).body.flag.configurations,
  ).toHaveLength(4)
  await owner
    .post(keys + '/' + replacement.key.id + '/revoke')
    .send({})
    .expect(204)
  for (const bulk of [true, false]) await evaluateWith(replacement.secret, bulk).expect(401)
  for (const path of [root + '/audit', keys]) {
    const res = await owner.get(path).expect(200)
    for (const needle of [key, replacement.secret, stored!.digest])
      expect(res.text).not.toContain(needle)
  }
  const bad = await Flag.findOne({ project: project.id }).lean()
  await Flag.collection.updateOne(
    { _id: bad!._id },
    { $set: { 'configurations.0.enabled': 'true' } },
  )
  await owner.patch(cfg).send({ version: 4, rollout: 50 }).expect(409)
  expect(await FlagVersion.countDocuments({ project: project.id })).toBe(3)
  await owner
    .post(root + '/archive')
    .send({ version: 3 })
    .expect(204)
  await evaluateWith(stageKey).expect(401)
  await owner.get(root).expect(404)
}, 20000)

it('provisions one store per owner and uses a real revocable key through the SDK', async () => {
  const owner = agent()
  await owner
    .post(api + '/auth/register')
    .send(credentials())
    .expect(201)
  const provision = async () =>
    (
      await owner
        .post(projects + '/demo')
        .send({})
        .expect(200)
    ).body.project
  const p = await provision()
  expect((await provision()).id).toBe(p.id)
  const root = projects + '/' + p.id
  const shop = root + '/demo'
  await owner.post(shop).send({ shopper: 'mia', url: 'http://localhost' }).expect(400)
  const data = (await owner.post(shop).send({ shopper: 'theo' }).expect(200)).body
  expect(data.flags).toHaveLength(4)
  expect(data.flags).toContainEqual(
    expect.objectContaining({ flagKey: 'premium-reports', value: true }),
  )
  const path = root + '/environments/' + p.environments[0].id + '/keys'
  const key = (await owner.get(path)).body.items[0]
  await owner
    .post(path + '/' + key.id + '/revoke')
    .send({})
    .expect(204)
  await owner.post(shop).send({ shopper: 'mia' }).expect(409)
  await owner
    .post(shop + '/connect')
    .send({})
    .expect(204)
  await owner.post(shop).send({ shopper: 'mia' }).expect(200)
})

it('shares a login budget across instances and never stores the address', async () => {
  const isolated = { ...env, JWT_SECRET: randomBytes(36).toString('hex') }
  const apps = [createApp(isolated, database), createApp(isolated, database)]
  const send = (i: number) =>
    request(apps[i % 2]!)
      .post(api + '/auth/login')
      .set('Origin', origin)
      .set('X-Flagship-Client', 'web')
      .send({})
  for (let i = 0; i < 15; i++) await send(i).expect(400)
  await send(15).expect(429)
  const { Security } = await database.models()
  const counters = await Security.find({ count: 16 }).lean()
  expect(counters).toHaveLength(1)
  expect(counters[0]?._id).toMatch(/^auth:[a-f0-9]{64}$/)
})
it('verifies the serverless default export and production cookie attributes', async () => {
  const { default: handler } = await import('../../api/index.js')
  await request(handler).get('/api/health').expect(200)
  await request(handler).get('/api/ready').expect(200)
  await request(handler).get('/api/unknown').expect(404)
  const secure = createApp(
    {
      ...env,
      NODE_ENV: 'production',
      CLIENT_URL: 'https://console.example.org',
      JWT_SECRET: randomBytes(48).toString('hex'),
    },
    database,
  )
  const response = await request(secure)
    .post(api + '/auth/register')
    .set('Origin', 'https://console.example.org')
    .set('X-Flagship-Client', 'web')
    .send(credentials())
    .expect(201)
  const header = response.headers['set-cookie']?.[0] ?? ''
  for (const part of ['__Host-flagship=', 'Path=/', 'Secure', 'HttpOnly', 'SameSite=Lax'])
    expect(header.includes(part)).toBe(true)
  expect(header.includes('Domain=')).toBe(false)
})
