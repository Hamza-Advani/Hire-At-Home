import { useId, useState, type FormEvent } from 'react'
import { reportReview } from '../lib/account'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { Alert } from './Status'

/** Lets a signed-in user send a review to the admin reports queue. */
export function ReportReviewButton({ reviewId }: { reviewId: string }) {
  const { session } = useAuth()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [state, setState] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  if (!session) return null
  if (state?.kind === 'success') return <Alert kind="success">{state.text}</Alert>

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (reason.trim().length < 10) {
      setState({ kind: 'error', text: 'Please describe the problem in at least 10 characters.' })
      return
    }
    setBusy(true)
    try {
      await reportReview(reviewId, reason)
      setState({ kind: 'success', text: 'Thank you. A moderator will check this review.' })
    } catch (err) {
      setState({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  if (!open)
    return (
      <button type="button" className="link-button small" onClick={() => setOpen(true)}>
        Report this review
      </button>
    )
  return (
    <form className="stack" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor={`${id}-r`}>What is wrong with this review?</label>
        <textarea id={`${id}-r`} rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      {state && <Alert kind={state.kind}>{state.text}</Alert>}
      <div className="btn-row">
        <button type="submit" className="btn btn-small" disabled={busy}>
          {busy ? 'Sending…' : 'Send report'}
        </button>
        <button type="button" className="btn btn-small btn-secondary" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  )
}
