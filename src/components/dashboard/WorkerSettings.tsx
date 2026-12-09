import { useState, type FormEvent } from 'react'
import {
  saveMySchedule,
  saveMyServiceAreas,
  setMyAvailability,
  updateMyWorkerProfile,
  type MyWorkerProfile,
} from '../../lib/account'
import { DAY_NAMES, DAY_ORDER, validateAvailability } from '../../lib/availability'
import { friendlyError } from '../../lib/errors'
import type { AreaRef, AvailabilityWindow, ServiceRef } from '../../lib/types'
import { hasErrors, LIMITS, validateWorkerProfile, type FieldErrors, type WorkerProfileInput } from '../../lib/validation'
import { groupAreasByZone } from '../../lib/zones'
import { Alert } from '../Status'

interface Props {
  userId: string
  initial: MyWorkerProfile
  areas: readonly AreaRef[]
  services: readonly ServiceRef[]
  onSaved: () => void
}

type Msg = { kind: 'success' | 'error'; text: string } | null

export function WorkerSettings({ userId, initial, areas, services, onSaved }: Props) {
  /* Availability toggle */
  const [available, setAvailable] = useState(initial.isAvailable)
  const [toggleMsg, setToggleMsg] = useState<Msg>(null)

  async function toggle() {
    const next = !available
    setAvailable(next)
    setToggleMsg(null)
    try {
      await setMyAvailability(userId, next)
      setToggleMsg({ kind: 'success', text: next ? 'You are now taking bookings.' : 'You are hidden from "available now" searches.' })
    } catch (err) {
      setAvailable(!next)
      setToggleMsg({ kind: 'error', text: friendlyError(err) })
    }
  }

  /* Profile */
  const [form, setForm] = useState<WorkerProfileInput>({
    headline: initial.headline,
    bio: initial.bio,
    hourlyRate: initial.hourlyRate?.toString() ?? '',
    serviceId: initial.serviceId,
    areaId: initial.areaId,
  })
  const [extraAreas, setExtraAreas] = useState<Set<number>>(new Set(initial.serviceAreas.map((s) => s.areaId)))
  const [errors, setErrors] = useState<FieldErrors<keyof WorkerProfileInput>>({})
  const [profileMsg, setProfileMsg] = useState<Msg>(null)
  const [savingProfile, setSavingProfile] = useState(false)

  async function saveProfile(e: FormEvent) {
    e.preventDefault()
    const errs = validateWorkerProfile(form)
    setErrors(errs)
    if (hasErrors(errs)) return
    setSavingProfile(true)
    setProfileMsg(null)
    try {
      await updateMyWorkerProfile(userId, {
        headline: form.headline,
        bio: form.bio,
        hourlyRate: Number(form.hourlyRate),
        serviceId: form.serviceId!,
        areaId: form.areaId!,
      })
      await saveMyServiceAreas(
        userId,
        [...extraAreas].filter((a) => a !== form.areaId).map((areaId) => ({ areaId, serviceId: form.serviceId! })),
      )
      setProfileMsg({ kind: 'success', text: 'Profile saved. It now appears in search.' })
      onSaved()
    } catch (err) {
      setProfileMsg({ kind: 'error', text: friendlyError(err) })
    } finally {
      setSavingProfile(false)
    }
  }

  /* Schedule */
  const [windows, setWindows] = useState<AvailabilityWindow[]>(initial.availability)
  const [scheduleMsg, setScheduleMsg] = useState<Msg>(null)
  const [savingSchedule, setSavingSchedule] = useState(false)

  function updateWindow(i: number, patch: Partial<AvailabilityWindow>) {
    setWindows((ws) => ws.map((w, j) => (j === i ? { ...w, ...patch } : w)))
  }

  async function saveSchedule() {
    const problem = validateAvailability(windows)
    if (problem) {
      setScheduleMsg({ kind: 'error', text: problem })
      return
    }
    setSavingSchedule(true)
    setScheduleMsg(null)
    try {
      await saveMySchedule(userId, windows)
      setScheduleMsg({ kind: 'success', text: 'Schedule saved.' })
    } catch (err) {
      setScheduleMsg({ kind: 'error', text: friendlyError(err) })
    } finally {
      setSavingSchedule(false)
    }
  }

  return (
    <div className="stack">
      <section className="card" aria-labelledby="avail-heading">
        <h2 id="avail-heading">Taking bookings</h2>
        {toggleMsg && <Alert kind={toggleMsg.kind}>{toggleMsg.text}</Alert>}
        <label className="checkbox">
          <input type="checkbox" role="switch" checked={available} onChange={toggle} aria-describedby="avail-hint" />
          {available ? 'Available: employers can send you requests' : 'Not available right now'}
        </label>
        <p id="avail-hint" className="hint small muted">Turn this off when you are busy or travelling.</p>
      </section>

      <form className="card" onSubmit={saveProfile} noValidate aria-labelledby="wp-heading">
        <h2 id="wp-heading">Your worker profile</h2>
        {profileMsg && <Alert kind={profileMsg.kind}>{profileMsg.text}</Alert>}
        <div className="field">
          <label htmlFor="wp-headline">Headline</label>
          <input id="wp-headline" type="text" maxLength={LIMITS.headlineMax} placeholder="e.g. Home cook for desi meals" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} aria-invalid={!!errors.headline} />
          {errors.headline && <span className="error">{errors.headline}</span>}
        </div>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor="wp-service">Main service</label>
            <select id="wp-service" value={form.serviceId ?? ''} onChange={(e) => setForm({ ...form, serviceId: Number(e.target.value) || null })} aria-invalid={!!errors.serviceId}>
              <option value="">Choose…</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            {errors.serviceId && <span className="error">{errors.serviceId}</span>}
          </div>
          <div className="field">
            <label htmlFor="wp-rate">Hourly rate (Rs)</label>
            <input id="wp-rate" type="number" inputMode="numeric" min={LIMITS.rateMin} max={LIMITS.rateMax} step={10} value={form.hourlyRate} onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })} aria-invalid={!!errors.hourlyRate} />
            {errors.hourlyRate && <span className="error">{errors.hourlyRate}</span>}
          </div>
        </div>
        <div className="field">
          <label htmlFor="wp-area">Main area (city: Karachi)</label>
          <select id="wp-area" value={form.areaId ?? ''} onChange={(e) => setForm({ ...form, areaId: Number(e.target.value) || null })} aria-invalid={!!errors.areaId}>
            <option value="">Choose…</option>
            {groupAreasByZone(areas).map((g) => (
              <optgroup key={g.zone} label={g.zone}>
                {g.areas.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
          {errors.areaId && <span className="error">{errors.areaId}</span>}
        </div>
        <details>
          <summary>Other areas you cover ({extraAreas.size})</summary>
          {groupAreasByZone(areas).map((g) => (
            <fieldset key={g.zone}>
              <legend>{g.zone}</legend>
              <div className="area-checks">
                {g.areas.map((a) => (
                  <label key={a.id} className="checkbox">
                    <input
                      type="checkbox"
                      checked={extraAreas.has(a.id)}
                      disabled={a.id === form.areaId}
                      onChange={(e) => {
                        const next = new Set(extraAreas)
                        if (e.target.checked) next.add(a.id)
                        else next.delete(a.id)
                        setExtraAreas(next)
                      }}
                    />
                    {a.name}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </details>
        <div className="field">
          <label htmlFor="wp-bio">About you (optional)</label>
          <textarea id="wp-bio" maxLength={LIMITS.bioMax} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} aria-invalid={!!errors.bio} />
          {errors.bio && <span className="error">{errors.bio}</span>}
        </div>
        <button type="submit" className="btn btn-small" disabled={savingProfile}>
          {savingProfile ? 'Saving…' : 'Save profile'}
        </button>
      </form>

      <section className="card" aria-labelledby="schedule-heading">
        <h2 id="schedule-heading">Weekly schedule</h2>
        {scheduleMsg && <Alert kind={scheduleMsg.kind}>{scheduleMsg.text}</Alert>}
        {windows.length === 0 && <p className="muted">No time slots yet. Add the days and hours you usually work.</p>}
        <ul className="plain-list stack">
          {windows.map((w, i) => (
            <li key={i} className="schedule-row">
              <div className="field">
                <label htmlFor={`sch-day-${i}`}>Day</label>
                <select id={`sch-day-${i}`} value={w.day} onChange={(e) => updateWindow(i, { day: Number(e.target.value) })}>
                  {DAY_ORDER.map((d) => (
                    <option key={d} value={d}>{DAY_NAMES[d]}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor={`sch-start-${i}`}>From</label>
                <input id={`sch-start-${i}`} type="time" value={w.startTime} onChange={(e) => updateWindow(i, { startTime: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor={`sch-end-${i}`}>To</label>
                <input id={`sch-end-${i}`} type="time" value={w.endTime} onChange={(e) => updateWindow(i, { endTime: e.target.value })} />
              </div>
              <button type="button" className="btn btn-small btn-secondary" onClick={() => setWindows((ws) => ws.filter((_, j) => j !== i))} aria-label={`Remove ${DAY_NAMES[w.day]} slot`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
        <div className="btn-row">
          <button type="button" className="btn btn-small btn-secondary" onClick={() => setWindows((ws) => [...ws, { day: 1, startTime: '09:00', endTime: '17:00' }])}>
            Add time slot
          </button>
          <button type="button" className="btn btn-small" onClick={saveSchedule} disabled={savingSchedule}>
            {savingSchedule ? 'Saving…' : 'Save schedule'}
          </button>
        </div>
      </section>
    </div>
  )
}
