import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

function publicError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error instanceof ZodError)
    return new ApiError(400, 'INVALID_INPUT', 'Check the request fields.')
  if (typeof error === 'object' && error && 'type' in error) {
    switch (error.type) {
      case 'entity.too.large':
        return new ApiError(413, 'BODY_TOO_LARGE', 'Request exceeds 32 KB.')
      case 'entity.parse.failed':
        return new ApiError(400, 'INVALID_JSON', 'Expected valid JSON.')
      case 'encoding.unsupported':
      case 'charset.unsupported':
        return new ApiError(415, 'UNSUPPORTED_ENCODING', 'Use UTF-8 JSON.')
    }
  }
  if (error instanceof URIError) return new ApiError(400, 'INVALID_URL', 'Malformed URL.')
  return new ApiError(500, 'INTERNAL_ERROR', 'Request could not be completed.')
}

export const handleError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) return next(error)
  const { status, code, message } = publicError(error)
  const fields =
    error instanceof ZodError
      ? [...new Set(error.issues.map((issue) => issue.path.join('.')).filter(Boolean))]
      : undefined
  res.status(status).json({ error: { code, message, fields } })
}
