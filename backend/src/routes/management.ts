import { z } from 'zod'
import { createDemo, reconnect, storefront } from '../services/demo.js'
import { Router } from 'express'
import type { Env } from '../config/env.js'
import type { ManagementStore } from '../contracts/management.js'
import { limitAuthentication, protectWrites } from '../middleware/security.js'
import { currentAccount, sessions } from '../middleware/session.js'
import { accounts } from '../services/accounts.js'
import * as input from '../validators/management.js'
import type { GetModels } from '../models/index.js'
import { releaseRoutes } from './releases.js'
import { projectRoutes } from './projects.js'

export function managementRoutes(env: Env, store: ManagementStore, models: GetModels) {
  const router = Router()
  const service = accounts(store)
  const session = sessions(env, service.current, models)
  const authLimit = limitAuthentication(models, env.JWT_SECRET)

  router.use(protectWrites(env.CLIENT_URL))

  router.post('/auth/register', authLimit, async (req, res) => {
    const account = await service.register(input.registration.parse(req.body))
    session.start(res, account.id)
    res.status(201).json({ account })
  })
  router.post('/auth/login', authLimit, async (req, res) => {
    const account = await service.authenticate(input.login.parse(req.body))
    session.start(res, account.id)
    res.json({ account })
  })
  router.post('/auth/logout', async (req, res) => {
    await session.logout(req.headers.cookie, res)
    res.status(204).end()
  })

  router.get('/account', session.requireAccount, (_req, res) => {
    res.json({ account: currentAccount(res) })
  })
  router.patch('/account', session.requireAccount, async (req, res) => {
    const { name } = input.profile.parse(req.body)
    res.json({ account: await service.rename(currentAccount(res).id, name) })
  })
  const projects = projectRoutes(store)
  projects.post('/demo', async (req, res) => {
    z.strictObject({}).parse(req.body)
    res.json({ project: await createDemo(models, currentAccount(res).id, env.JWT_SECRET) })
  })
  projects.post('/:projectId/demo', async (req, res) => {
    const { shopper } = z.strictObject({ shopper: z.enum(['mia', 'theo', 'june']) }).parse(req.body)
    res.json(
      await storefront(
        models,
        { ownerId: currentAccount(res).id, ...input.projectParams.parse(req.params) },
        env,
        shopper,
      ),
    )
  })
  projects.post('/:projectId/demo/connect', async (req, res) => {
    z.strictObject({}).parse(req.body)
    await reconnect(
      models,
      { ownerId: currentAccount(res).id, ...input.projectParams.parse(req.params) },
      env.JWT_SECRET,
    )
    res.status(204).end()
  })
  projects.use('/:projectId', releaseRoutes(models))
  router.use('/projects', session.requireAccount, projects)
  return router
}
