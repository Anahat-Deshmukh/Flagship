import { it, expect, vi, afterEach } from 'vitest'
import { createClient } from '../src/index.js'
const client = createClient({
  baseUrl: 'https://api.example.org',
  apiKey: 'synthetic',
  timeoutMs: 30,
})
const user = { userId: 'u' }
const flag = {
  flagKey: 'checkout',
  version: 1,
  enabled: true,
  value: false,
  reason: 'ALLOWLIST',
  environment: 'dev',
  timestamp: new Date().toISOString(),
}
afterEach(() => {
  vi.unstubAllGlobals()
})
it('returns literal booleans and merges missing defaults', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json(flag))
    .mockResolvedValueOnce(Response.json({ flags: [flag] }))
  vi.stubGlobal('fetch', fetcher)
  expect(await client.isEnabled('checkout', user, true)).toBe(false)
  expect(await client.evaluateAll(user, { other: true })).toEqual({ other: true, checkout: false })
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
    redirect: 'error',
    headers: { Authorization: 'Bearer synthetic' },
  })
})
it.each(['http', 'network', 'malformed', 'timeout'])(
  'uses caller defaults on %s',
  async (reason) => {
    vi.stubGlobal('fetch', async (_: URL, { signal }: { signal: AbortSignal }) => {
      if (reason === 'timeout')
        return new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('timeout'))),
        )
      if (reason === 'network') throw Error()
      return reason === 'http'
        ? new Response(null, { status: 401 })
        : Response.json({ value: false, flags: [{ value: false }] })
    })
    expect(await client.isEnabled('checkout', user, true)).toBe(true)
    expect(await client.evaluateAll(user, { test: true })).toEqual({ test: true })
  },
)
