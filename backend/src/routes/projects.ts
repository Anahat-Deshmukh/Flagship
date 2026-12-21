import { Router } from 'express'
import type { ManagementStore } from '../contracts/management.js'
import { currentAccount } from '../middleware/session.js'
import { projects } from '../services/projects.js'
import * as input from '../validators/management.js'

export function projectRoutes(store: ManagementStore) {
  const router = Router()
  const service = projects(store)

  router.get('/', async (req, res) => {
    const { page, limit } = input.pagination.parse(req.query)
    res.json(await service.list(currentAccount(res).id, page, limit))
  })
  router.post('/', async (req, res) => {
    const draft = input.createProject.parse(req.body)
    const project = await service.create(currentAccount(res).id, draft)
    res.status(201).json({ project })
  })
  router.get('/:projectId', async (req, res) => {
    const { projectId } = input.projectParams.parse(req.params)
    res.json({ project: await service.get(currentAccount(res).id, projectId) })
  })
  router.patch('/:projectId', async (req, res) => {
    const { projectId } = input.projectParams.parse(req.params)
    const { version, ...fields } = input.editProject.parse(req.body)
    const project = await service.change(currentAccount(res).id, projectId, version, {
      type: 'edit',
      fields,
    })
    res.json({ project })
  })
  router.post('/:projectId/archive', async (req, res) => {
    const { projectId } = input.projectParams.parse(req.params)
    const { version } = input.archiveProject.parse(req.body)
    await service.change(currentAccount(res).id, projectId, version, { type: 'archive' })
    res.status(204).end()
  })
  router.post('/:projectId/environments', async (req, res) => {
    const { projectId } = input.projectParams.parse(req.params)
    const { version, ...environment } = input.addEnvironment.parse(req.body)
    const project = await service.change(currentAccount(res).id, projectId, version, {
      type: 'addEnvironment',
      environment,
    })
    res.status(201).json({ project })
  })
  return router
}
