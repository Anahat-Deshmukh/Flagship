import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import type { Request, RequestHandler } from 'express'
import type { GetModels } from '../models/index.js'
import { ApiError } from './errors.js'

function client(req: Request) {
  const forwarded =
    process.env.VERCEL === '1'
      ? req.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
      : undefined
  return ipKeyGenerator(
    forwarded && isIP(forwarded) ? forwarded : (req.socket.remoteAddress ?? '127.0.0.1'),
  )
}
const exceeded = () => new ApiError(429, 'RATE_LIMIT', 'Too many requests. Try again later.')
export function limitRequests(limit: number, windowMs: number) {
  return rateLimit({
    limit,
    windowMs,
    keyGenerator: client,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(exceeded()),
  })
}

export function limitAuthentication(models: GetModels, secret: string): RequestHandler {
  const window = 15 * 60_000
  return async (req, res, next) => {
    const end = (Math.floor(Date.now() / window) + 1) * window
    const digest = createHmac('sha256', secret)
      .update('auth:' + end + ':' + client(req))
      .digest('hex')
    const { Security } = await models()
    const counter = await Security.findOneAndUpdate(
      { _id: 'auth:' + digest },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(end) } },
      { upsert: true, returnDocument: 'after' },
    ).lean()
    if (!counter || counter.count > 15) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((end - Date.now()) / 1000))))
      throw exceeded()
    }
    next()
  }
}

export function protectWrites(origin: string): RequestHandler {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
    if (req.get('Origin') !== origin || req.get('X-Flagship-Client') !== 'web') {
      return next(new ApiError(403, 'ORIGIN_REJECTED', 'Untrusted request.'))
    }
    if (!req.is('application/json')) {
      return next(new ApiError(415, 'JSON_REQUIRED', 'Use application/json.'))
    }
    next()
  }
}
