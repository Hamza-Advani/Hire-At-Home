import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Alert } from '../../components/Status'
import { friendlyError } from '../../lib/errors'

export function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-PK', { dateStyle: 'medium' })
}

export interface ReasonAction {
  key: string
  label: string
  kind?: 'primary' | 'accent' | 'danger' | 'secondary'
  run: (reason: string) => Promise<void>
}

/**
 * Moderation actions that each need a short reason (Design Guide, section 16:
 * "Each action asks for a short reason, saved to the activity log").
 * The database rejects empty reasons too; this only gives earlier feedback.
 */
export function ReasonActions({
  actions,
  onDone,
  label = 'Reason (saved to the activity log)',
  children,
}: {
  actions: ReasonAction[]
  onDone: (message: string) => void
  label?: string
  children?: ReactNode
}) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(e: FormEvent, action: ReasonAction) {
    e.preventDefault()
    setError(null)
    if (reason.trim().length < 3) {
      setError('Please give a short reason (at least 3 characters).')
      return
    }
    setPending(action.key)
    try {
      await action.run(reason.trim())
      setReason('')
      onDone(`${action.label}: done.`)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setPending(null)
    }
  }

  return (
    <form className="stack" onSubmit={(e) => e.preventDefault()} noValidate>
      {children}
      <div className="field">
        <label htmlFor={`${id}-reason`}>{label}</label>
        <textarea
          id={`${id}-reason`}
          maxLength={500}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
        />
        {error && (
          <span className="error" id={`${id}-err`}>
            {error}
          </span>
        )}
      </div>
      <div className="btn-col">
        {actions.map((a) => (
          <button
            key={a.key}
            type="submit"
            className={`btn btn-block ${a.kind === 'accent' ? 'btn-accent' : a.kind === 'danger' ? 'btn-danger-outline' : a.kind === 'secondary' ? 'btn-secondary' : ''}`}
            disabled={pending !== null}
            onClick={(e) => run(e, a)}
          >
            {pending === a.key ? 'Saving…' : a.label}
          </button>
        ))}
      </div>
    </form>
  )
}

export function Notice({ message }: { message: { kind: 'success' | 'error'; text: string } | null }) {
  return message ? <Alert kind={message.kind}>{message.text}</Alert> : null
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="skeleton-list" role="status" aria-live="polite">
      <span className="visually-hidden">Loading…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton-row" aria-hidden="true">
          <span className="skeleton-line short" />
          <span className="skeleton-line" />
        </div>
      ))}
    </div>
  )
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="error-panel" role="alert">
      <p className="error-title">Something went wrong</p>
      <p>{message}</p>
      <button type="button" className="btn btn-secondary btn-small" onClick={onRetry}>
        Try again
      </button>
    </div>
  )
}
