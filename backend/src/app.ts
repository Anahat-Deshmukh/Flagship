import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import type { Env } from './config/env.js'
import type { Database } from './config/database.js'
import { managementStore } from './storage/management.js'
import { ApiError, handleError } from './middleware/errors.js'
import { limitRequests } from './middleware/security.js'
import { evaluationRoutes } from './routes/evaluation.js'
import { managementRoutes } from './routes/management.js'

export function createApp(env: Env, database: Database) {
  const app = express()
  app.disable('x-powered-by')
  app.use(
    helmet(),
    cors({
      origin: (origin, done) => done(null, origin === env.CLIENT_URL),
      credentials: true,
      allowedHeaders: ['Content-Type', 'X-Flagship-Client'],
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    }),
  )
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use(limitRequests(240, 60_000), express.json({ limit: '32kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })
  app.get('/api/ready', limitRequests(30, 60_000), async (_req, res) => {
    try {
      await database.ping()
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(503, 'DATABASE_UNAVAILABLE', 'Database unavailable.')
    }
    res.json({ status: 'ready' })
  })

  app.use('/api/v1/evaluate', evaluationRoutes(database.models))
  app.use('/api/manage', managementRoutes(env, managementStore(database.models), database.models))

  app.use(() => {
    throw new ApiError(404, 'NOT_FOUND', 'Route not found.')
  })
  app.use(handleError)
  return app
}
