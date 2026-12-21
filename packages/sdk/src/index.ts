/** Server-side SDK contract. The HTTP implementation follows the evaluation API. */
export type Attributes = Record<string, string | number | boolean>

export interface EvaluationContext {
  userId: string
  attributes?: Attributes
}

export interface Evaluation {
  flagKey: string
  value: boolean
  enabled: boolean
  reason:
    'DISABLED' | 'BLOCKLIST' | 'ALLOWLIST' | 'TARGETING_RULE' | 'PERCENTAGE_ROLLOUT' | 'FALLBACK'
  environment: string
  version: number | null
  timestamp: string
}

export interface ClientOptions {
  apiKey: string
  baseUrl: string
  timeoutMs?: number
}

export interface FlagshipClient {
  isEnabled(flagKey: string, context: EvaluationContext, defaultValue?: boolean): Promise<boolean>
  evaluateAll(
    context: EvaluationContext,
    defaults?: Record<string, boolean>,
  ): Promise<Record<string, boolean>>
}

const reasons = new Set([
  'DISABLED',
  'BLOCKLIST',
  'ALLOWLIST',
  'TARGETING_RULE',
  'PERCENTAGE_ROLLOUT',
  'FALLBACK',
])
function valid(value: unknown): value is Evaluation {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<Evaluation>
  return (
    typeof v.flagKey === 'string' &&
    /^[a-z][a-z0-9._-]{0,79}$/.test(v.flagKey) &&
    typeof v.enabled === 'boolean' &&
    typeof v.value === 'boolean' &&
    typeof v.environment === 'string' &&
    typeof v.reason === 'string' &&
    reasons.has(v.reason) &&
    typeof v.timestamp === 'string' &&
    Number.isFinite(Date.parse(v.timestamp)) &&
    (v.reason === 'FALLBACK'
      ? v.version === null
      : typeof v.version === 'number' && Number.isSafeInteger(v.version) && v.version > 0)
  )
}

/** baseUrl is the trusted API origin, without /api/v1. Keep this client on the server. */
export function createClient({ apiKey, baseUrl, timeoutMs = 3000 }: ClientOptions) {
  if (typeof window !== 'undefined') throw new Error('Use this client on a server.')
  const url = new URL(baseUrl)
  if (
    !apiKey ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.hash ||
    url.search ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 30000
  )
    throw new Error('Invalid Flagship configuration.')
  async function post(path: string, body: unknown): Promise<unknown> {
    const res = await fetch(new URL('/api/v1/evaluate' + path, url), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error('Evaluation failed')
    return res.json()
  }
  async function decisions({ userId, attributes }: EvaluationContext): Promise<Evaluation[]> {
    const body = await post('/all', { userId, attributes })
    if (
      !body ||
      typeof body !== 'object' ||
      !('flags' in body) ||
      !Array.isArray(body.flags) ||
      !body.flags.every(valid)
    )
      throw new Error('Invalid bulk response')
    return body.flags
  }
  return {
    decisions,
    async isEnabled(
      flagKey: string,
      { userId, attributes }: EvaluationContext,
      defaultValue = false,
    ) {
      try {
        const result = await post('', { flagKey, userId, attributes, defaultValue })
        return valid(result) && result.flagKey === flagKey ? result.value : defaultValue
      } catch {
        return defaultValue
      }
    },
    async evaluateAll(context: EvaluationContext, defaults: Record<string, boolean> = {}) {
      try {
        const flags = await decisions(context)
        return {
          ...defaults,
          ...Object.fromEntries(
            flags.map((f) => [
              f.flagKey,
              f.reason === 'FALLBACK' && Object.hasOwn(defaults, f.flagKey)
                ? defaults[f.flagKey]!
                : f.value,
            ]),
          ),
        }
      } catch {
        return { ...defaults }
      }
    },
  } satisfies FlagshipClient & { decisions: typeof decisions }
}
