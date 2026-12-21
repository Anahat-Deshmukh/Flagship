import { useEffect, useRef, type ReactNode } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react'
import { Button } from './ui/button'
import type { Page } from '@/lib/api'

export function Loading() {
  return (
    <div className="stack" role="status">
      <span className="sr-only">Loading</span>
      {[1, 2, 3].map((i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  )
}
export function Problem({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div role="alert" className="problem">
      <AlertCircle size={17} />
      <span>{error.message}</span>
      {retry && (
        <Button size="sm" variant="outline" onClick={retry}>
          Retry
        </Button>
      )}
    </div>
  )
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="panel empty">
      <Inbox size={25} />
      <h2>{title}</h2>
      {children}
    </div>
  )
}
export function Heading({
  title,
  info,
  children,
}: {
  title: string
  info?: string
  children?: ReactNode
}) {
  return (
    <div className="row spread heading">
      <div>
        <h1>{title}</h1>
        {info && <p>{info}</p>}
      </div>
      {children}
    </div>
  )
}
export function Pager({
  data,
  change,
}: {
  data: Pick<Page<unknown>, 'page' | 'limit' | 'total'>
  change: (n: number) => void
}) {
  const { page, limit, total } = data
  if (total <= limit && page === 1) return null
  return (
    <div className="row spread pager">
      <span>
        {total} records · Page {page} of {Math.max(Math.ceil(total / limit), 1)}
      </span>
      <div className="row">
        <Button
          size="icon"
          variant="outline"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => change(page - 1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          size="icon"
          variant="outline"
          aria-label="Next page"
          disabled={page * limit >= total}
          onClick={() => change(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <div className="row spread mb-5">
        <h2>{title}</h2>
        <Button size="icon" aria-label="Close dialog" variant="ghost" onClick={close}>
          <X />
        </Button>
      </div>
      {children}
    </dialog>
  )
}
export function Toggle({
  label,
  on,
  change,
  disabled,
}: {
  label: string
  on: boolean
  change: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className="switch shrink-0"
      role="switch"
      aria-label={label}
      aria-checked={on}
      onClick={change}
      disabled={disabled}
    >
      <span />
    </button>
  )
}
export function confirmChange(action: string, production: boolean) {
  return (
    !production || window.confirm('Production change — ' + action + '? This affects live users.')
  )
}
export function Rollout({ value, change }: { value: number; change: (n: number) => void }) {
  return (
    <div className="stack">
      <div className="row spread">
        <label htmlFor="percent">Rollout percentage</label>
        <span className="row">
          <input
            className="number"
            id="percent"
            type="number"
            value={Number.isNaN(value) ? '' : value}
            onChange={(e) => change(e.target.valueAsNumber)}
            required
            min="0"
            max="100"
            step="0.01"
          />
          %
        </span>
      </div>
      <input
        type="range"
        aria-label="Adjust rollout"
        min="0"
        max="100"
        step="0.01"
        value={value || 0}
        onChange={(e) => change(e.target.valueAsNumber)}
        style={{ background: 'linear-gradient(to right,#5687ff ' + (value || 0) + '%,#30333b 0)' }}
      />
    </div>
  )
}
