import { useState, type FormEvent } from 'react'
import { updateMyProfile } from '../../lib/account'
import { useAuth } from '../../lib/auth'
import { friendlyError } from '../../lib/errors'
import { validateFullName, validatePhone } from '../../lib/validation'
import { Alert } from '../Status'

/** Name and private phone number for the signed-in user. */
export function ProfileSettings() {
  const { profile, refreshProfile } = useAuth()
  const [fullName, setFullName] = useState(profile?.fullName ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [errors, setErrors] = useState<{ fullName?: string; phone?: string }>({})
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!profile) return null
  const isWorker = profile.role === 'worker'

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const errs = { fullName: validateFullName(fullName, true), phone: validatePhone(phone, isWorker) }
    setErrors(errs)
    if (errs.fullName || errs.phone) return
    setBusy(true)
    setMessage(null)
    try {
      await updateMyProfile(profile!.id, fullName, phone)
      await refreshProfile()
      setMessage({ kind: 'success', text: 'Saved.' })
    } catch (err) {
      setMessage({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card" onSubmit={onSubmit} noValidate aria-labelledby="settings-heading">
      <h2 id="settings-heading">Your details</h2>
      {message && <Alert kind={message.kind}>{message.text}</Alert>}
      <div className="field">
        <label htmlFor="s-name">Full name</label>
        <input id="s-name" type="text" autoComplete="name" maxLength={80} value={fullName} onChange={(e) => setFullName(e.target.value)} aria-invalid={!!errors.fullName} />
        {errors.fullName && <span className="error">{errors.fullName}</span>}
      </div>
      <div className="field">
        <label htmlFor="s-phone">Mobile number{isWorker ? '' : ' (optional)'}</label>
        <input id="s-phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0300-1234567" maxLength={12} value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} aria-describedby="s-phone-hint" />
        <span id="s-phone-hint" className="hint">
          {isWorker
            ? 'Private. Shown only to an employer after you accept their booking.'
            : 'Private. Never shown to workers or other users.'}
        </span>
        {errors.phone && <span className="error">{errors.phone}</span>}
      </div>
      <button type="submit" className="btn btn-small" disabled={busy}>
        {busy ? 'Saving…' : 'Save details'}
      </button>
    </form>
  )
}
