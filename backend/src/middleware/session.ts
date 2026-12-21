import type { GetModels } from '../models/index.js'
import { createHash, randomUUID } from 'node:crypto'
import { parse } from 'cookie'
import type { CookieOptions, RequestHandler, Response } from 'express'
import jwt from 'jsonwebtoken'
import type { Env } from '../config/env.js'
import type { Account } from '../contracts/management.js'
import { ApiError } from './errors.js'

const lifetimeSeconds = 60 * 60
const issuer = 'flagship'
const audience = 'flagship-management'

export function sessions(
  env: Env,
  loadAccount: (id: string) => Promise<Account | null>,
  models: GetModels,
) {
  const production = env.NODE_ENV === 'production'
  const cookie = production ? '__Host-flagship' : 'flagship-session'
  const options: CookieOptions = { httpOnly: true, secure: production, sameSite: 'lax', path: '/' }

  function start(res: Response, id: string) {
    const token = jwt.sign({}, env.JWT_SECRET, {
      subject: id,
      algorithm: 'HS256',
      issuer,
      audience,
      expiresIn: lifetimeSeconds,
      jwtid: randomUUID(),
    })
    res.cookie(cookie, token, { ...options, maxAge: lifetimeSeconds * 1000 })
  }

  function end(res: Response) {
    res.clearCookie(cookie, options)
  }

  function subject(header: string | undefined) {
    const token = parse(header ?? '')[cookie]
    if (!token) return
    try {
      const claims = jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer,
        audience,
        maxAge: lifetimeSeconds,
      })
      if (
        typeof claims !== 'string' &&
        typeof claims.exp === 'number' &&
        typeof claims.sub === 'string' &&
        /^[a-f0-9]{24}$/.test(claims.sub) &&
        typeof claims.jti === 'string'
      ) {
        return {
          owner: claims.sub,
          id: 'session:' + createHash('sha256').update(claims.jti).digest('hex'),
          expiresAt: new Date(claims.exp * 1000),
        }
      }
    } catch {
      // Missing, malformed and expired sessions all require a fresh sign-in.
      return
    }
  }

  async function logout(header: string | undefined, res: Response) {
    const session = subject(header)
    if (session) {
      const { Security } = await models()
      await Security.updateOne(
        { _id: session.id },
        { $set: { expiresAt: session.expiresAt } },
        { upsert: true },
      )
    }
    end(res)
  }
  const requireAccount: RequestHandler = async (req, res, next) => {
    const session = subject(req.headers.cookie)
    const account =
      session &&
      !(await (await models()).Security.exists({ _id: session.id })) &&
      (await loadAccount(session.owner))
    if (!account) {
      end(res)
      throw new ApiError(401, 'SESSION_EXPIRED', 'Please sign in again.')
    }
    res.locals.account = account
    next()
  }

  return { start, logout, requireAccount }
}

export function currentAccount(res: Response): Account {
  const account: Account | undefined = res.locals.account
  if (!account) throw new ApiError(401, 'SESSION_REQUIRED', 'Please sign in.')
  return account
}
