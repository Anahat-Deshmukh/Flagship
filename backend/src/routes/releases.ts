import { Router, type Response } from 'express'
import { currentAccount } from '../middleware/session.js'
import type { GetModels } from '../models/index.js'
import { overview } from '../services/evaluation.js'
import { apiKeys } from '../services/api-keys.js'
import { listAudit } from '../services/audit.js'
import { configurations } from '../services/configurations.js'
import { flags } from '../services/flags.js'
import { pagination, projectParams } from '../validators/management.js'
import * as input from '../validators/releases.js'

function scope(res: Response, params: { projectId: string }) {
  return { ownerId: currentAccount(res).id, projectId: params.projectId }
}

export function releaseRoutes(models: GetModels) {
  const router = Router({ mergeParams: true })
  const definitions = flags(models)
  const settings = configurations(models)
  const keys = apiKeys(models)

  router.get('/flags', async (req, res) => {
    const project = scope(res, projectParams.parse(req.params))
    res.json(await definitions.list(project, input.flagQuery.parse(req.query)))
  })
  router.post('/flags', async (req, res) => {
    const project = scope(res, projectParams.parse(req.params))
    const flag = await definitions.create(project, input.flagDraft.parse(req.body))
    res.status(201).json({ flag })
  })
  router.get('/flags/:flagId', async (req, res) => {
    const ids = input.flagParams.parse(req.params)
    res.json({ flag: await definitions.get(scope(res, ids), ids.flagId) })
  })
  router.patch('/flags/:flagId', async (req, res) => {
    const ids = input.flagParams.parse(req.params)
    const body = input.flagEdit.parse(req.body)
    res.json({
      flag: await definitions.change(scope(res, ids), ids.flagId, { action: 'edit', body }),
    })
  })
  for (const action of ['archive', 'restore'] as const) {
    router.post('/flags/:flagId/' + action, async (req, res) => {
      const ids = input.flagParams.parse(req.params)
      const body = input.flagState.parse(req.body)
      res.json({ flag: await definitions.change(scope(res, ids), ids.flagId, { action, body }) })
    })
  }

  const config = '/flags/:flagId/environments/:environmentId'
  router.post(config + '/preview', async (req, res) => {
    const ids = input.configurationParams.parse(req.params)
    const body = input.preview.parse(req.body)
    res.json(await settings.preview(scope(res, ids), ids.flagId, ids.environmentId, body))
  })
  router.patch(config, async (req, res) => {
    const ids = input.configurationParams.parse(req.params)
    const body = input.configurationEdit.parse(req.body)
    res.json({
      configuration: await settings.change(scope(res, ids), ids.flagId, ids.environmentId, body),
    })
  })
  router.get(config + '/history', async (req, res) => {
    const ids = input.configurationParams.parse(req.params)
    const { page, limit } = pagination.parse(req.query)
    res.json(await settings.history(scope(res, ids), ids.flagId, ids.environmentId, page, limit))
  })
  router.post(config + '/rollback', async (req, res) => {
    const ids = input.configurationParams.parse(req.params)
    const body = input.rollback.parse(req.body)
    res.json({
      configuration: await settings.change(scope(res, ids), ids.flagId, ids.environmentId, body),
    })
  })

  router.get('/environments/:environmentId/overview', async (req, res) => {
    const ids = input.keyParams.parse(req.params)
    res.json(await overview(models, scope(res, ids), ids.environmentId))
  })
  const keyPath = '/environments/:environmentId/keys'
  router.get(keyPath, async (req, res) => {
    const ids = input.keyParams.parse(req.params)
    const { page, limit } = pagination.parse(req.query)
    res.json(await keys.list(scope(res, ids), ids.environmentId, page, limit))
  })
  router.post(keyPath, async (req, res) => {
    const ids = input.keyParams.parse(req.params)
    const { name, confirmProduction } = input.keyDraft.parse(req.body)
    res
      .status(201)
      .json(await keys.create(scope(res, ids), ids.environmentId, name, confirmProduction))
  })
  for (const action of ['rotate', 'revoke'] as const) {
    router.post(keyPath + '/:keyId/' + action, async (req, res) => {
      const ids = input.issuedKeyParams.parse(req.params)
      const { confirmProduction } = input.confirmation.parse(req.body)
      const replacement = await keys.retire(
        scope(res, ids),
        ids.environmentId,
        ids.keyId,
        action,
        confirmProduction,
      )
      if (replacement) res.status(201).json(replacement)
      else res.status(204).end()
    })
  }
  router.get('/audit', async (req, res) => {
    const project = scope(res, projectParams.parse(req.params))
    const { page, limit, environmentId } = input.auditQuery.parse(req.query)
    res.json(await listAudit(models, project, page, limit, environmentId))
  })
  return router
}
