import { Router } from 'express'
import { z } from 'zod'
import { attributes } from '../engine/targeting.js'
import { authenticate } from '../middleware/evaluation.js'
import { ApiError } from '../middleware/errors.js'
import { limitRequests } from '../middleware/security.js'
import type { GetModels } from '../models/index.js'
import { decisions } from '../services/evaluation.js'
import { userId } from '../validators/releases.js'

const context = z.strictObject({ userId, attributes: attributes.optional() })
const single = context.extend({
  flagKey: z
    .string()
    .max(80)
    .regex(/^[a-z][a-z0-9]*(?:[-._][a-z0-9]+)*$/),
  defaultValue: z.boolean().optional(),
})
export function evaluationRoutes(models: GetModels) {
  const router = Router()
  router.use(limitRequests(180, 60_000))
  for (const bulk of [true, false]) {
    router.post(bulk ? '/all' : '/', async (req, res) => {
      const scope = await authenticate(models, req.get('Authorization'))
      if (scope.demo && !bulk)
        throw new ApiError(403, 'DEMO_ONLY', 'Storefront keys require bulk evaluation.')
      const input = (bulk ? context : single).parse(req.body)
      const flags = await decisions(models, scope, input)
      res.json(bulk ? { flags } : flags[0])
    })
  }
  return router
}
