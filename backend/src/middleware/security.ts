import { rateLimit } from 'express-rate-limit'
import type { RequestHandler } from 'express'
import { ApiError } from './errors.js'

export function limitRequests(limit: number, windowMs: number) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new ApiError(429, 'RATE_LIMIT', 'Too many requests. Try again later.')),
  })
}

// Browser management writes must require a preflight from any other origin.
// Evaluation clients will use a separate bearer-only router.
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
