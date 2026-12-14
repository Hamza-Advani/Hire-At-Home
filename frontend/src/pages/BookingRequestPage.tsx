import { Lock, MapPin } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { BookingTimeline } from '../components/BookingTimeline'
import { Alert, Loading, SampleBadge } from '../components/Status'
import { Turnstile } from '../components/Turnstile'
import { Avatar, StatusChip } from '../components/ui'
import { requestBooking } from '../lib/account'
import { getBusySlots, getWorker } from '../lib/api'
import { useAuth } from '../lib/auth'
import { karachiToday } from '../lib/calendar'
import { isBackendConfigured, SERVICE_UNAVAILABLE } from '../lib/env'
import { friendlyError } from '../lib/errors'
import { captureError } from '../lib/monitoring'
import { usePageMeta } from '../lib/seo'
import { daySlots, DURATIONS, nextDates, slotLabel } from '../lib/slots'
import { useAsync } from '../lib/useAsync'
import { useReferenceData } from '../lib/useReferenceData'
import { hasErrors, LIMITS, validateBooking, type BookingInput, type FieldErrors } from '../lib/validation'
import { findArea } from '../lib/zones'

const DAYS_SHOWN = 14
const STEP_NAMES = ['Pick a time', 'Review & send', 'Request sent'] as const

function dayName(dateKey: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(`${dateKey}T12:00:00+05:00`).toLocaleDateString('en-GB', { ...opts, timeZone: 'Asia/Karachi' })
}

/** Three steps (prototype screen 05): pick an open slot, add details, then follow the request. */
export default function BookingRequestPage() {
  const { workerId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { session, profile } = useAuth()
  const { areas, services } = useReferenceData()
  const { data: worker, loading, error: loadError } = useAsync(() => getWorker(workerId), [workerId])
  const [today] = useState(karachiToday)
  const busy = useAsync(
    () => (worker ? getBusySlots(worker.id, new Date(`${today}T00:00:00+05:00`), DAYS_SHOWN) : Promise.resolve([])),
    [worker?.id ?? null, today],
  )

  usePageMeta({
    title: worker ? `Book ${worker.fullName}` : 'Request a booking',
    description:
      'Request a booking with a home worker in Karachi. The worker accepts or declines, and you see their number once accepted.',
    path: `/book/${workerId}`,
    noIndex: true,
  })

  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [duration, setDuration] = useState(4)
  const [date, setDate] = useState<string | null>(null)
  const [form, setForm] = useState<BookingInput>({ serviceId: null, areaId: null, scheduledFor: '', notes: '' })
  const [errors, setErrors] = useState<FieldErrors<keyof BookingInput | 'captcha'>>({})
  const [token, setToken] = useState<string | null>(null)
  const [resetKey, setResetKey] = useState(0)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null)
  // Captured once so slots do not flicker between renders.
  const [now] = useState(() => new Date())

  const dates = useMemo(() => {
    if (!worker) return []
    return nextDates(today, DAYS_SHOWN).map((key) => {
      const slots = daySlots(key, worker.availability, busy.data ?? [], duration, now)
      return { key, slots, open: slots.some((s) => !s.disabled) }
    })
  }, [worker, today, busy.data, duration, now])

  if (loading)
    return (
      <div className="page container">
        <Loading label="Loading worker…" />
      </div>
    )
  if (loadError)
    return (
      <div className="page container">
        <Alert kind="error">{loadError}</Alert>
      </div>
    )
  if (!worker)
    return (
      <div className="page container">
        <h1>Worker not found</h1>
        <Link className="btn" to="/search">
          Back to search
        </Link>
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
  const chosenDay = dates.find((d) => d.key === date)
  const chosenSlot = chosenDay?.slots.find((s) => s.iso === form.scheduledFor && !s.disabled)
  const cost = worker.hourlyRate != null ? worker.hourlyRate * duration : null

  function continueToDetails() {
    if (!chosenSlot) {
      setErrors({ scheduledFor: 'Choose a date and time.' })
      return
    }
    setErrors({})
    setStep(1)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setMessage(null)
    const input = { ...form, serviceId, areaId }
    const errs: FieldErrors<keyof BookingInput | 'captcha'> = validateBooking(input)
    if (!token) errs.captcha = 'Please complete the security check.'
    setErrors(errs)
    if (hasErrors(errs)) return

    if (!isBackendConfigured) {
      setMessage({ kind: 'error', text: SERVICE_UNAVAILABLE })
      return
    }
    if (!session) {
      navigate('/signin', { state: { from: location.pathname } })
      return
    }
    if (profile?.role !== 'employer') {
      setMessage({ kind: 'error', text: 'Only household accounts can request bookings.' })
      return
    }
    setSending(true)
    try {
      await requestBooking(
        {
          workerId: worker!.id,
          serviceId: serviceId!,
          areaId: areaId!,
          scheduledFor: input.scheduledFor,
          notes: input.notes,
          durationHours: duration,
        },
        token!,
      )
      setStep(2)
    } catch (err) {
      if (!(err instanceof Error && 'userMessage' in err)) captureError(err, { where: 'requestBooking' })
      setMessage({ kind: 'error', text: friendlyError(err) })
    } finally {
      setSending(false)
      setResetKey((k) => k + 1)
    }
  }

  const area = findArea(areas, areaId)
  const service = services.find((s) => s.id === serviceId)

  return (
    <div className="page container narrow">
      <p>
        <Link to={`/workers/${worker.slug || worker.id}`}>← Back to profile</Link>
      </p>
      <h1>Request a booking</h1>
      <ol className="steps" aria-label="Booking steps">
        {STEP_NAMES.map((name, i) => (
          <li key={name} className={i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
            {name}
          </li>
        ))}
      </ol>
      <div className="card worker-card-head panel-pad">
        <Avatar name={worker.fullName} />
        <div>
          <strong>{worker.fullName}</strong> {worker.isSample && <SampleBadge />}
          <p className="muted small">{worker.headline}</p>
        </div>
      </div>
      {!worker.isAvailable && <Alert kind="warning">This worker is not taking bookings right now.</Alert>}
      {!session && isBackendConfigured && step < 2 && (
        <Alert kind="info">
          You will be asked to{' '}
          <Link to="/signin" state={{ from: location.pathname }}>
            sign in
          </Link>{' '}
          before the request is sent.
        </Alert>
      )}
      {message && <Alert kind={message.kind}>{message.text}</Alert>}

      {step === 0 && (
        <section className="card panel-pad stack" aria-labelledby="step-time" data-testid="booking-step-time">
          <h2 id="step-time" className="panel-title">
            Pick a date and time
          </h2>
          <div className="field">
            <label htmlFor="b-duration">Duration</label>
            <select
              id="b-duration"
              value={duration}
              onChange={(e) => {
                setDuration(Number(e.target.value))
                setForm({ ...form, scheduledFor: '' })
              }}
            >
              {DURATIONS.map((h) => (
                <option key={h} value={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </div>
          <fieldset>
            <legend>Pick a date</legend>
            <ul className="date-strip">
              {dates.map((d) => (
                <li key={d.key}>
                  <button
                    type="button"
                    aria-pressed={date === d.key}
                    disabled={!d.open || !worker.isAvailable}
                    aria-label={`${dayName(d.key, { weekday: 'long', day: 'numeric', month: 'long' })}${d.open ? '' : ', no open times'}`}
                    onClick={() => {
                      setDate(d.key)
                      setForm({ ...form, scheduledFor: '' })
                    }}
                  >
                    <small>{dayName(d.key, { weekday: 'short' })}</small>
                    {Number(d.key.slice(8))}
                  </button>
                </li>
              ))}
            </ul>
          </fieldset>
          {chosenDay && (
            <fieldset>
              <legend>Time slot on {dayName(chosenDay.key, { weekday: 'long', day: 'numeric', month: 'long' })}</legend>
              <ul className="slot-grid" data-testid="slot-grid">
                {chosenDay.slots.map((s) => (
                  <li key={s.iso}>
                    <button
                      type="button"
                      aria-pressed={form.scheduledFor === s.iso}
                      disabled={s.disabled}
                      aria-label={`${slotLabel(s.label)}${s.reason === 'booked' ? ', already booked' : s.reason === 'past' ? ', too soon' : ''}`}
                      onClick={() => setForm({ ...form, scheduledFor: s.iso })}
                    >
                      {slotLabel(s.label)}
                    </button>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          {!chosenDay && worker.isAvailable && (
            <p className="muted small">
              {dates.some((d) => d.open)
                ? 'Pick a day to see open start times. Crossed-out days have no free time.'
                : `No open times in the next ${DAYS_SHOWN} days for ${duration} hours. Try a shorter duration.`}
            </p>
          )}
          {busy.error && <p className="small muted">Booked times could not be loaded; the worker confirms when accepting.</p>}
          {errors.scheduledFor && <span className="error">{errors.scheduledFor}</span>}
          <button type="button" className="btn" disabled={!worker.isAvailable} onClick={continueToDetails}>
            Continue
          </button>
        </section>
      )}

      {step === 1 && (
        <form className="card panel-pad stack" onSubmit={onSubmit} noValidate aria-label="Booking request" data-testid="booking-form">
          <h2 className="panel-title">Review & send</h2>
          <dl className="summary-list" aria-label="Summary">
            <dt>When</dt>
            <dd>
              {dayName(date!, { weekday: 'long', day: 'numeric', month: 'long' })},{' '}
              {chosenSlot ? slotLabel(chosenSlot.label) : ''}
            </dd>
            <dt>Duration</dt>
            <dd>{duration} hours</dd>
            {cost != null && (
              <>
                <dt>Estimate</dt>
                <dd>
                  Rs {cost.toLocaleString('en-PK')}{' '}
                  <span className="small muted">
                    ({duration} × Rs {worker.hourlyRate!.toLocaleString('en-PK')}, agreed with the worker)
                  </span>
                </dd>
              </>
            )}
          </dl>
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
            <label htmlFor="b-notes">Message to the worker (optional)</label>
            <textarea
              id="b-notes"
              maxLength={LIMITS.notesMax}
              value={form.notes}
              placeholder="e.g. Two rooms and the kitchen. We have a cat."
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              aria-invalid={!!errors.notes}
              aria-describedby="b-notes-hint"
            />
            <span id="b-notes-hint" className="hint">
              {form.notes.length}/{LIMITS.notesMax}
            </span>
            {errors.notes && <span className="error">{errors.notes}</span>}
          </div>
          <p className="sample-note" data-testid="address-note">
            <MapPin size={16} aria-hidden="true" />
            <span>
              Only the area ({area?.name ?? 'not chosen'}) is sent now. Share your full address and phone number after
              the worker accepts; please do not type them here.
            </span>
          </p>
          {errors.scheduledFor && <span className="error">{errors.scheduledFor}</span>}
          <div className="field">
            <span className="label-text">Security check</span>
            <Turnstile action="booking" onToken={setToken} resetKey={resetKey} />
            {errors.captcha && <span className="error">{errors.captcha}</span>}
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(0)}>
              Back
            </button>
            <button type="submit" className="btn" disabled={sending || !worker.isAvailable}>
              {sending ? 'Sending…' : 'Send booking request'}
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <section className="card panel-pad stack" aria-labelledby="step-sent" data-testid="booking-sent">
          <h2 id="step-sent" className="panel-title">
            Request sent
          </h2>
          <p className="pill-row">
            <StatusChip status="requested" />
            <span className="muted">Waiting for {worker.fullName.split(' ')[0]} to accept or decline.</span>
          </p>
          <p>
            {worker.fullName} will accept or decline your request for{' '}
            <strong>
              {dayName(date!, { weekday: 'long', day: 'numeric', month: 'long' })}
              {chosenSlot ? `, ${slotLabel(chosenSlot.label)}` : ''}
            </strong>{' '}
            ({service?.name ?? 'service'}, {duration} hours).
          </p>
          <BookingTimeline status="requested" />
          <p className="phone-mask" role="img" aria-label="Phone number hidden until accepted">
            <span aria-hidden="true">03•• ••• ••••</span>
            <Lock size={16} aria-hidden="true" />
          </p>
          <p className="small muted">
            Once accepted, you can call or message the worker from your bookings, and add the job to your calendar with
            a reminder the evening before.
          </p>
          <Link className="btn" to="/dashboard">
            Go to my bookings
          </Link>
        </section>
      )}
      {step < 2 && <p className="small muted">All times are Karachi time.</p>}
    </div>
  )
}
