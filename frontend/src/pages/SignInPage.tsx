import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Alert } from '../components/Status'
import { Turnstile } from '../components/Turnstile'
import { useAuth } from '../lib/auth'
import { isBackendConfigured, SERVICE_UNAVAILABLE } from '../lib/env'
import { friendlyError } from '../lib/errors'
import { usePageMeta } from '../lib/seo'
import type { Role } from '../lib/types'
import { validateEmail, validateFullName, validateOtpCode } from '../lib/validation'

export default function SignInPage() {
  usePageMeta({
    title: 'Sign in or create an account',
    description: 'Sign in to HireAtHome with a one-time code sent to your email. No password needed.',
    path: '/signin',
  })
  const { session, requestOtp, verifyOtp } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const next = (location.state as { from?: string } | null)?.from ?? '/dashboard'
  // /signin?mode=signup&role=worker opens the sign-up variant with a role preselected.
  const [params] = useSearchParams()
  const signup = params.get('mode') === 'signup'

  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<Role>(params.get('role') === 'worker' ? 'worker' : 'employer')
  const [code, setCode] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [resetKey, setResetKey] = useState(0)
  const [errors, setErrors] = useState<{ email?: string; fullName?: string; code?: string; captcha?: string }>({})
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to={next} replace />

  async function sendCode(e: FormEvent) {
    e.preventDefault()
    setMessage(null)
    const errs = {
      email: validateEmail(email),
      fullName: validateFullName(fullName),
      captcha: token ? undefined : 'Please complete the security check.',
    }
    setErrors(errs)
    if (errs.email || errs.fullName || errs.captcha) return
    if (!isBackendConfigured) {
      setMessage(SERVICE_UNAVAILABLE)
      return
    }
    setBusy(true)
    try {
      await requestOtp({ email, role, fullName, captchaToken: token! })
      setStep('code')
    } catch (err) {
      setMessage(friendlyError(err))
    } finally {
      setBusy(false)
      // Tokens are single-use: always get a fresh one.
      setResetKey((k) => k + 1)
    }
  }

  async function checkCode(e: FormEvent) {
    e.preventDefault()
    setMessage(null)
    const codeError = validateOtpCode(code)
    setErrors({ code: codeError })
    if (codeError) return
    setBusy(true)
    try {
      await verifyOtp(email, code)
      navigate(next, { replace: true })
    } catch (err) {
      setMessage(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page container narrow">
      <h1>{signup ? 'Create your account' : 'Sign in or create an account'}</h1>
      <p className="muted">We email you a 6-digit code. No password needed.</p>
      {message && <Alert kind="error">{message}</Alert>}

      {step === 'email' ? (
        <form className="card" onSubmit={sendCode} noValidate aria-label="Request a sign-in code">
          <div className="field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'email-error' : undefined}
              required
            />
            {errors.email && <span id="email-error" className="error">{errors.email}</span>}
          </div>

          <fieldset className="role-choice">
            <legend>{signup ? 'I am a' : 'New here? I am a'}</legend>
            <label className={`role-tile${role === 'employer' ? ' selected' : ''}`}>
              <input type="radio" name="role" value="employer" checked={role === 'employer'} onChange={() => setRole('employer')} />
              <strong>Household</strong>
              <small>I want to hire help</small>
            </label>
            <label className={`role-tile${role === 'worker' ? ' selected' : ''}`}>
              <input type="radio" name="role" value="worker" checked={role === 'worker'} onChange={() => setRole('worker')} />
              <strong>Worker</strong>
              <small>I want to find work</small>
            </label>
            <p className="hint small muted">Only used when your account is first created.</p>
          </fieldset>

          <div className="field">
            <label htmlFor="full-name">Your name (for new accounts)</label>
            <input
              id="full-name"
              type="text"
              autoComplete="name"
              value={fullName}
              maxLength={80}
              onChange={(e) => setFullName(e.target.value)}
              aria-invalid={!!errors.fullName}
              aria-describedby={errors.fullName ? 'name-error' : undefined}
            />
            {errors.fullName && <span id="name-error" className="error">{errors.fullName}</span>}
          </div>

          <div className="field">
            <span className="label-text">Security check</span>
            <Turnstile action="signin" onToken={setToken} resetKey={resetKey} />
            {errors.captcha && <span className="error">{errors.captcha}</span>}
          </div>

          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Sending…' : 'Email me a code'}
          </button>
        </form>
      ) : (
        <form className="card" onSubmit={checkCode} noValidate aria-label="Enter your sign-in code">
          <Alert kind="success">
            We sent a code to <strong>{email}</strong>. It expires in 15 minutes. Check spam if you cannot find it.
          </Alert>
          <div className="field">
            <label htmlFor="otp">6-digit code</label>
            <input
              id="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              aria-invalid={!!errors.code}
              aria-describedby={errors.code ? 'otp-error' : undefined}
              required
            />
            {errors.code && <span id="otp-error" className="error">{errors.code}</span>}
          </div>
          <div className="btn-row">
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setStep('email')
                setCode('')
              }}
            >
              Use a different email or resend
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
