import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Alert, Loading, SampleBadge } from '../components/Status'
import { Turnstile } from '../components/Turnstile'
import { requestBooking } from '../lib/account'
import { getWorker } from '../lib/api'
import { useAuth } from '../lib/auth'
import { isBackendConfigured } from '../lib/env'
import { friendlyError } from '../lib/errors'
import { captureError } from '../lib/monitoring'
import { usePageMeta } from '../lib/seo'
import { useAsync } from '../lib/useAsync'
import { useReferenceData } from '../lib/useReferenceData'
import { hasErrors, LIMITS, validateBooking, type BookingInput, type FieldErrors } from '../lib/validation'
import { findArea } from '../lib/zones'

/** Value for <input type="datetime-local"> in the user's local time. */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function BookingRequestPage() {
  const { workerId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { session, profile } = useAuth()
  const { areas, services } = useReferenceData()
  const { data: worker, loading, error: loadError } = useAsync(() => getWorker(workerId), [workerId])

  usePageMeta({
    title: worker ? `Book ${worker.fullName}` : 'Request a booking',
    description: 'Request a booking with a home worker in Karachi. The worker accepts or declines, and you see their number once accepted.',
    path: `/book/${workerId}`,
    noIndex: true,
  })

  const [form, setForm] = useState<BookingInput>({ serviceId: null, areaId: null, scheduledFor: '', notes: '' })
  const [errors, setErrors] = useState<FieldErrors<keyof BookingInput | 'captcha'>>({})
  const [token, setToken] = useState<string | null>(null)
  const [resetKey, setResetKey] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null)
  // Captured once so the date limits stay stable across re-renders.
  const [now] = useState(() => new Date())

  if (loading) return <div className="page container"><Loading label="Loading worker…" /></div>
  if (loadError) return <div className="page container"><Alert kind="error">{loadError}</Alert></div>
  if (!worker)
    return (
      <div className="page container">
        <h1>Worker not found</h1>
        <Link className="btn" to="/search">Back to search</Link>
      </div>
    )

  // The worker's services and areas: main profile first, then extra coverage.
  const serviceIds = [...new Set([worker.serviceId, ...worker.serviceAreas.map((s) => s.serviceId)])].filter(
    (id): id is number => id != null,
  )
  const areaIds = [...new Set([worker.areaId, ...worker.serviceAreas.map((s) => s.areaId)])].filter(
    (id): id is number => id != null,
  )
  const serviceId = form.serviceId ?? worker.serviceId
  const areaId = form.areaId ?? worker.areaId

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setMessage(null)
    const input = { ...form, serviceId, areaId }
    const errs: FieldErrors<keyof BookingInput | 'captcha'> = validateBooking(input)
    if (!token) errs.captcha = 'Please complete the security check.'
    setErrors(errs)
    if (hasErrors(errs)) return

    if (!isBackendConfigured) {
      setMessage({ kind: 'info', text: 'Bookings are not connected yet on this demo deployment. This form will work once the live backend is switched on.' })
      return
    }
    if (!session) {
      navigate('/signin', { state: { from: location.pathname } })
      return
    }
    if (profile?.role !== 'employer') {
      setMessage({ kind: 'error', text: 'Only employer accounts can request bookings.' })
      return
    }
    setBusy(true)
    try {
      await requestBooking(
        { workerId: worker!.id, serviceId: serviceId!, areaId: areaId!, scheduledFor: input.scheduledFor, notes: input.notes },
        token!,
      )
      navigate('/dashboard', { state: { flash: 'Booking requested. You will see the worker’s number once they accept.' } })
    } catch (err) {
      if (!(err instanceof Error && 'userMessage' in err)) captureError(err, { where: 'requestBooking' })
      setMessage({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
      setResetKey((k) => k + 1)
    }
  }

  return (
    <div className="page container narrow">
      <p>
        <Link to={`/workers/${worker.id}`}>← Back to profile</Link>
      </p>
      <h1>Request a booking</h1>
      <p>
        With <strong>{worker.fullName}</strong> {worker.isSample && <SampleBadge />}
        <br />
        <span className="muted">{worker.headline}</span>
      </p>
      {!worker.isAvailable && <Alert kind="warning">This worker is not taking bookings right now.</Alert>}
      {!session && isBackendConfigured && (
        <Alert kind="info">
          You will be asked to <Link to="/signin" state={{ from: location.pathname }}>sign in</Link> before the request is sent.
        </Alert>
      )}
      {message && <Alert kind={message.kind}>{message.text}</Alert>}

      <form className="card" onSubmit={onSubmit} noValidate aria-label="Booking request" data-testid="booking-form">
        <div className="field">
          <label htmlFor="b-service">Service</label>
          <select
            id="b-service"
            value={serviceId ?? ''}
            onChange={(e) => setForm({ ...form, serviceId: Number(e.target.value) || null })}
            aria-invalid={!!errors.serviceId}
          >
            <option value="">Choose a service</option>
            {serviceIds.map((id) => (
              <option key={id} value={id}>
                {services.find((s) => s.id === id)?.name ?? `Service ${id}`}
              </option>
            ))}
          </select>
          {errors.serviceId && <span className="error">{errors.serviceId}</span>}
        </div>

        <div className="field">
          <label htmlFor="b-area">Area</label>
          <select
            id="b-area"
            value={areaId ?? ''}
            onChange={(e) => setForm({ ...form, areaId: Number(e.target.value) || null })}
            aria-invalid={!!errors.areaId}
          >
            <option value="">Choose an area</option>
            {areaIds.map((id) => {
              const a = findArea(areas, id)
              return (
                <option key={id} value={id}>
                  {a ? `${a.name} (${a.zone})` : `Area ${id}`}
                </option>
              )
            })}
          </select>
          {errors.areaId && <span className="error">{errors.areaId}</span>}
        </div>

        <div className="field">
          <label htmlFor="b-when">Date and time</label>
          <input
            id="b-when"
            type="datetime-local"
            min={toLocalInput(now)}
            max={toLocalInput(new Date(now.getTime() + LIMITS.bookingDaysAhead * 86400000))}
            value={form.scheduledFor}
            onChange={(e) => setForm({ ...form, scheduledFor: e.target.value })}
            aria-invalid={!!errors.scheduledFor}
            aria-describedby="b-when-hint"
            required
          />
          <span id="b-when-hint" className="hint">Within the next 90 days.</span>
          {errors.scheduledFor && <span className="error">{errors.scheduledFor}</span>}
        </div>

        <div className="field">
          <label htmlFor="b-notes">Notes for the worker (optional)</label>
          <textarea
            id="b-notes"
            maxLength={LIMITS.notesMax}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            aria-invalid={!!errors.notes}
            aria-describedby="b-notes-hint"
          />
          <span id="b-notes-hint" className="hint">
            {form.notes.length}/{LIMITS.notesMax}. Do not share your phone number here; it is shared after acceptance.
          </span>
          {errors.notes && <span className="error">{errors.notes}</span>}
        </div>

        <div className="field">
          <span className="label-text">Security check</span>
          <Turnstile action="booking" onToken={setToken} resetKey={resetKey} />
          {errors.captcha && <span className="error">{errors.captcha}</span>}
        </div>

        <button type="submit" className="btn" disabled={busy || !worker.isAvailable}>
          {busy ? 'Sending…' : 'Send booking request'}
        </button>
      </form>
    </div>
  )
}
