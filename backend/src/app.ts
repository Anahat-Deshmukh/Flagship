import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import type { Env } from './config/env.js'
import type { ManagementStore } from './contracts/management.js'
import { ApiError, handleError } from './middleware/errors.js'
import { limitRequests } from './middleware/security.js'
import { managementRoutes } from './routes/management.js'

export function createApp(env: Env, ping: () => Promise<void>, store?: ManagementStore) {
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
      await ping()
    } catch {
      throw new ApiError(503, 'DATABASE_UNAVAILABLE', 'Database unavailable.')
    }
    res.json({ status: 'ready' })
  })

  // Only expose account operations when a persistent store has been supplied.
  if (store) app.use('/api/manage', managementRoutes(env, store))

  app.use(() => {
    throw new ApiError(404, 'NOT_FOUND', 'Route not found.')
  })
  app.use(handleError)
  return app
}
