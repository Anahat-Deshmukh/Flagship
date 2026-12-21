import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'

const schema = z.object({
  email: z.email('Enter a valid email address.'),
  password: z
    .string()
    .min(12, 'Use at least 12 characters.')
    .refine((p) => new TextEncoder().encode(p).length <= 72, 'Use up to 72 UTF-8 bytes.'),
})
export default function Auth({ registering = false }: { registering?: boolean }) {
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{ name: string; email: string; password: string }>()
  const [error, setError] = useState('')
  const [params] = useSearchParams()
  const demo = params.has('demo')
  const navigate = useNavigate()
  const cache = useQueryClient()
  return (
    <main className="auth console">
      <form
        className="panel stack"
        onSubmit={handleSubmit(async ({ email, password, name }) => {
          const parsed = schema.safeParse({ email: email.trim(), password })
          if (!parsed.success) return setError(parsed.error.issues[0]!.message)
          try {
            await api(
              registering ? '/auth/register' : '/auth/login',
              registering ? { name, ...parsed.data } : parsed.data,
            )
            cache.clear()
            navigate(demo ? '/app/demo' : '/app/overview', { replace: true })
          } catch (e) {
            setError((e as Error).message)
          }
        })}
      >
        <img width="37" alt="" src="/flagship.svg" />
        <h1>{registering ? 'Create your account' : 'Welcome back'}</h1>
        <p>
          {demo
            ? 'Sign in to explore your own live demo store.'
            : registering
              ? 'Start managing your releases with Flagship.'
              : 'Sign in to your Flagship workspace.'}
        </p>
        {params.has('expired') && <p role="status">Your session expired. Please sign in again.</p>}
        {registering && (
          <label>
            Name
            <input autoComplete="name" required maxLength={80} {...register('name')} />
          </label>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" required {...register('email')} />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            required
            {...register('password')}
          />
        </label>
        {registering && <small>At least 12 characters, up to 72 UTF-8 bytes.</small>}
        {error && (
          <div role="alert" className="problem">
            {error}
          </div>
        )}
        <Button disabled={isSubmitting}>
          {registering ? 'Create account' : 'Sign in'}
          <ArrowRight />
        </Button>
        <p>
          {registering ? 'Already a member?' : 'New to Flagship?'}{' '}
          <Link
            className="accent"
            to={(registering ? '/login' : '/register') + (demo ? '?demo=1' : '')}
          >
            {registering ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </form>
    </main>
  )
}
