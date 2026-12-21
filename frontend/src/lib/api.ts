import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useState } from 'react'

export type Account = { id: string; name: string; email: string }
export type Project = {
  id: string
  name: string
  description: string
  version: number
  demo?: boolean
  environments: Environment[]
}
export type Environment = { id: string; key: string; name: string }
export type Rule = {
  attribute: string
  operator: string
  operand: string | boolean | number | (string | number | boolean)[]
  value: boolean
}
export type Configuration = {
  environmentId: string
  enabled: boolean
  rollout: number
  version: number
  allowlist: string[]
  blocklist: string[]
  rules: Rule[]
  onValue: boolean
  offValue: boolean
  fallbackValue: boolean
}
export type Flag = {
  id: string
  name: string
  key: string
  description: string
  tags: string[]
  configurations: Configuration[]
  version: number
  archived: boolean
  createdAt: string
}
export type Page<T> = { items: T[]; page: number; limit: number; total: number }
export type Evaluation = {
  value: boolean
  reason: string
  enabled: boolean
  flagKey: string
  version: number | null
  bucket: number | null
  timestamp: string
  environment: string
}
export type Workspace = {
  account: Account
  project: Project
  env: Environment
  base: string
  link: (page: string, flag?: string) => string
  projectCount: number
}
export const Notices = createContext<(text: string, failed?: boolean) => void>(() => {})
export const date = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

export class RequestError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch('/api/manage' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Flagship-Client': 'web' },
    credentials: 'same-origin',
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
    body: JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/') && location.pathname.startsWith('/app'))
      window.dispatchEvent(new Event('session-expired'))
    const fields = data?.error?.fields
    const more = fields?.length ? ' Check ' + fields.join(', ') + '.' : ''
    throw new RequestError(
      res.status,
      (data?.error?.message ?? 'Request failed. Try again.') + more,
      data?.error?.code,
    )
  }
  if (!data) throw new Error('Unexpected server response.')
  return data as T
}

export function useData<T>(path: string) {
  return useQuery({
    queryKey: ['management', path],
    queryFn: ({ signal }) => api<T>(path, undefined, 'GET', signal),
    enabled: !!path,
  })
}
export function useAction() {
  const client = useQueryClient()
  const notify = useContext(Notices)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function run<T>(task: () => Promise<T>, message: string, done?: (value: T) => void) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const value = await task()
      await client.invalidateQueries({ queryKey: ['management'] })
      done?.(value)
      if (message) notify(message)
    } catch (e) {
      const text = e instanceof Error ? e.message : 'Please try again.'
      setError(text)
      notify(text, true)
      if (e instanceof RequestError && e.status === 409)
        void client.invalidateQueries({ queryKey: ['management'] })
    } finally {
      setPending(false)
    }
  }
  return { pending, error, run }
}
export const projectPath = (id: string, section = 'overview', env = '', flag = '') =>
  '/app/' + section + '?p=' + id + (env ? '&e=' + env : '') + (flag ? '&f=' + flag : '')
export const setupDemo = () => api<{ project: Project }>('/projects/demo', {})
