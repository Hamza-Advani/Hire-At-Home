import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Alert, EmptyState, Loading } from '../components/Status'
import { Turnstile } from '../components/Turnstile'
import { WhatsAppButton } from '../components/WhatsAppButton'
import { listComplaints, listMyBookings, submitComplaint } from '../lib/account'
import { useAuth } from '../lib/auth'
import { isBackendConfigured } from '../lib/env'
import { friendlyError } from '../lib/errors'
import { usePageMeta } from '../lib/seo'
import { useAsync } from '../lib/useAsync'
import { hasErrors, LIMITS, validateComplaint, type FieldErrors } from '../lib/validation'

function MyComplaints({ userId, refresh }: { userId: string; refresh: number }) {
  const { data, loading, error } = useAsync(async () => {
    const all = await listComplaints()
    return all.filter((c) => c.reporterId === userId)
  }, [userId, refresh])
  if (loading) return <Loading />
  if (error) return <Alert kind="error">{error}</Alert>
  if (!data?.length) return <EmptyState title="You have not reported any problems." />
  return (
    <ul className="plain-list stack">
      {data.map((c) => (
        <li key={c.id} className="card">
          <div className="worker-card-head">
            <h3>{c.subject}</h3>
            <span className={`badge ${c.status === 'resolved' ? 'badge-available' : 'badge-status-requested'}`}>
              {c.status === 'resolved' ? 'Resolved' : 'Open'}
            </span>
          </div>
          <p className="small">{c.message}</p>
          {c.adminNote && (
            <p className="small">
              <strong>Our reply:</strong> {c.adminNote}
            </p>
          )}
          <p className="small muted">{new Date(c.createdAt).toLocaleDateString('en-PK')}</p>
        </li>
      ))}
    </ul>
  )
}

export default function ComplaintsPage() {
  usePageMeta({
    title: 'Report a problem',
    description: 'Report a problem with a booking, worker or employer on HireAtHome. Our team reviews every complaint.',
    path: '/complaints',
  })
  const { session, profile } = useAuth()
  const location = useLocation()
  const bookings = useAsync(async () => (session ? listMyBookings() : []), [session?.user.id ?? null])

  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [bookingId, setBookingId] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [resetKey, setResetKey] = useState(0)
  const [errors, setErrors] = useState<FieldErrors<'subject' | 'message' | 'captcha'>>({})
  const [notice, setNotice] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setNotice(null)
    const errs: FieldErrors<'subject' | 'message' | 'captcha'> = validateComplaint({ subject, message })
    if (!token) errs.captcha = 'Please complete the security check.'
    setErrors(errs)
    if (hasErrors(errs)) return
    if (!isBackendConfigured) {
      setNotice({ kind: 'info', text: 'Complaints are not connected yet on this demo deployment. Please use WhatsApp for now.' })
      return
    }
    setBusy(true)
    try {
      await submitComplaint({ subject, message, bookingId: bookingId || null }, token!)
      setSubject('')
      setMessage('')
      setBookingId('')
      setNotice({ kind: 'success', text: 'Thank you. Your complaint was sent and our team will review it.' })
      setRefresh((r) => r + 1)
    } catch (err) {
      setNotice({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
      setResetKey((k) => k + 1)
    }
  }

  const signedIn = Boolean(session && profile)

  return (
    <div className="page container narrow">
      <h1>Report a problem</h1>
      <p>
        Tell us about a problem with a booking, a worker or an employer. Our team reviews every report. For anything
        urgent or unsafe, message us on WhatsApp.
      </p>
      <p>
        <WhatsAppButton label="Urgent? WhatsApp us" message="Assalam o Alaikum, I need urgent help with HireAtHome." />
      </p>

      {!signedIn && isBackendConfigured && (
        <Alert kind="info">
          Please <Link to="/signin" state={{ from: location.pathname }}>sign in</Link> to send a complaint, so we can
          follow up with you.
        </Alert>
      )}
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}

      <form className="card" onSubmit={onSubmit} noValidate aria-label="Complaint form" data-testid="complaint-form">
        <div className="field">
          <label htmlFor="c-subject">Subject</label>
          <input id="c-subject" type="text" maxLength={LIMITS.subjectMax} value={subject} onChange={(e) => setSubject(e.target.value)} aria-invalid={!!errors.subject} disabled={isBackendConfigured && !signedIn} />
          {errors.subject && <span className="error">{errors.subject}</span>}
        </div>
        {signedIn && (bookings.data?.length ?? 0) > 0 && (
          <div className="field">
            <label htmlFor="c-booking">Related booking (optional)</label>
            <select id="c-booking" value={bookingId} onChange={(e) => setBookingId(e.target.value)}>
              <option value="">Not about a specific booking</option>
              {bookings.data!.map((b) => (
                <option key={b.id} value={b.id}>
                  {(profile?.role === 'worker' ? b.employerName : b.workerName) ?? 'Booking'} ·{' '}
                  {new Date(b.createdAt).toLocaleDateString('en-PK')} · {b.status}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="c-message">What happened?</label>
          <textarea id="c-message" maxLength={LIMITS.messageMax} value={message} onChange={(e) => setMessage(e.target.value)} aria-invalid={!!errors.message} aria-describedby="c-message-hint" disabled={isBackendConfigured && !signedIn} />
          <span id="c-message-hint" className="hint">
            {message.length}/{LIMITS.messageMax}
          </span>
          {errors.message && <span className="error">{errors.message}</span>}
        </div>
        <div className="field">
          <span className="label-text">Security check</span>
          <Turnstile action="complaint" onToken={setToken} resetKey={resetKey} />
          {errors.captcha && <span className="error">{errors.captcha}</span>}
        </div>
        <button type="submit" className="btn" disabled={busy || (isBackendConfigured && !signedIn)}>
          {busy ? 'Sending…' : 'Send complaint'}
        </button>
      </form>

      {signedIn && (
        <section className="stack" aria-labelledby="my-complaints">
          <h2 id="my-complaints">Your reports</h2>
          <MyComplaints userId={profile!.id} refresh={refresh} />
        </section>
      )}
    </div>
  )
}
