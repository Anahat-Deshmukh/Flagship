import { Router } from 'express'
import type { Env } from '../config/env.js'
import type { ManagementStore } from '../contracts/management.js'
import { limitRequests, protectWrites } from '../middleware/security.js'
import { currentAccount, sessions } from '../middleware/session.js'
import { accounts } from '../services/accounts.js'
import * as input from '../validators/management.js'
import type { GetModels } from '../models/index.js'
import { releaseRoutes } from './releases.js'
import { projectRoutes } from './projects.js'

export function managementRoutes(env: Env, store: ManagementStore, models: GetModels) {
  const router = Router()
  const service = accounts(store)
  const session = sessions(env, service.current)
  const authLimit = limitRequests(15, 15 * 60_000)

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
  router.post('/auth/logout', (_req, res) => {
    session.end(res)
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
  projects.use('/:projectId', releaseRoutes(models))
  router.use('/projects', session.requireAccount, projects)
  return router
}
