import { z } from 'zod'

function validDatabase(uri: string, isTest: boolean) {
  try {
    const url = new URL(uri)
    const name = url.pathname.slice(1)
    if (
      !/^mongodb(\+srv)?:$/.test(url.protocol) ||
      !url.hostname ||
      !/^[\w-]+$/.test(name) ||
      ['admin', 'local', 'config'].includes(name) ||
      url.hash
    )
      return false
    if (!isTest) return /^flagship(?:[_-][\w-]+)?$/i.test(name) && !/^flagship_test_/i.test(name)
    return (
      url.protocol === 'mongodb:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
      /^flagship_test_[a-z0-9_]+$/.test(name) &&
      !url.search &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    MONGODB_URI: z.string().trim().min(1),
    JWT_SECRET: z.string().trim().min(32),
    CLIENT_URL: z
      .url({ protocol: /^https?$/ })
      .refine((url) => URL.canParse(url) && new URL(url).origin === url),
    PORT: z.coerce.number().int().min(1).max(65535).default(5050),
  })
  .superRefine((env, ctx) => {
    if (!validDatabase(env.MONGODB_URI, env.NODE_ENV === 'test')) {
      ctx.addIssue({ code: 'custom', path: ['MONGODB_URI'], message: 'Use a dedicated database' })
    }
    if (env.NODE_ENV === 'production' && !env.CLIENT_URL.startsWith('https://')) {
      ctx.addIssue({ code: 'custom', path: ['CLIENT_URL'], message: 'HTTPS is required' })
    }
  })

export type Env = z.infer<typeof schema>

export function readEnvironment(source: NodeJS.ProcessEnv): Env {
  const uriName = source.NODE_ENV === 'test' ? 'TEST_MONGODB_URI' : 'MONGODB_URI'
  const parsed = schema.safeParse({ ...source, MONGODB_URI: source[uriName] })
  if (!parsed.success) {
    const fields = new Set(
      parsed.error.issues.map((issue) =>
        issue.path[0] === 'MONGODB_URI' ? uriName : String(issue.path[0]),
      ),
    )
    throw new Error(
      `Invalid or missing ${[...fields].join(', ')}. Check backend/.env and README.md.`,
    )
  }
  return parsed.data
}
