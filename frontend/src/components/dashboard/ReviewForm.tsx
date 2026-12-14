import { useState, type FormEvent } from 'react'
import { submitReview } from '../../lib/account'
import { friendlyError } from '../../lib/errors'
import { hasErrors, LIMITS, validateReview } from '../../lib/validation'
import { Alert } from '../Status'
import { Turnstile } from '../Turnstile'

interface Props {
  bookingId: string
  /** Who is being reviewed, for the heading (e.g. "the worker"). */
  subject: string
  /** Tags the reviewer may pick (WORKER_TAGS or HOUSEHOLD_TAGS); the server checks the direction. */
  tagOptions: readonly string[]
  onDone: () => void
}

const MAX_TAGS = 4

/** 1-5 star review with comment, sent through the Turnstile-protected Edge Function. */
export function ReviewForm({ bookingId, subject, tagOptions, onDone }: Props) {
  const [rating, setRating] = useState(0)
  const [tags, setTags] = useState<string[]>([])
  const [comment, setComment] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [resetKey, setResetKey] = useState(0)
  const [errors, setErrors] = useState<{ rating?: string; comment?: string; captcha?: string }>({})
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const idBase = `review-${bookingId}`

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setMessage(null)
    const errs = { ...validateReview({ rating, comment }), captcha: token ? undefined : 'Please complete the security check.' }
    setErrors(errs)
    if (hasErrors(errs)) return
    setBusy(true)
    try {
      await submitReview({ bookingId, rating, comment, tags }, token!)
      onDone()
    } catch (err) {
      setMessage(friendlyError(err))
      setResetKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="review-form" onSubmit={onSubmit} noValidate aria-label={`Review ${subject}`}>
      {message && <Alert kind="error">{message}</Alert>}
      <fieldset>
        <legend>Rate {subject}</legend>
        <div className="star-input" role="radiogroup" aria-describedby={errors.rating ? `${idBase}-rating-error` : undefined}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="star-option">
              <input type="radio" name={`${idBase}-rating`} value={n} checked={rating === n} onChange={() => setRating(n)} />
              <span aria-hidden="true">{n <= rating ? '★' : '☆'}</span>
              <span className="visually-hidden">
                {n} star{n === 1 ? '' : 's'}
              </span>
            </label>
          ))}
        </div>
        {errors.rating && (
          <span id={`${idBase}-rating-error`} className="error">
            {errors.rating}
          </span>
        )}
      </fieldset>
      <fieldset className="check-list">
        <legend>What stood out? (optional)</legend>
        <div className="seg">
          {tagOptions.map((t) => (
            <label key={t}>
              <input
                type="checkbox"
                checked={tags.includes(t)}
                disabled={!tags.includes(t) && tags.length >= MAX_TAGS}
                onChange={(e) => setTags(e.target.checked ? [...tags, t] : tags.filter((x) => x !== t))}
              />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${idBase}-comment`}>Comment (optional)</label>
        <textarea
          id={`${idBase}-comment`}
          maxLength={LIMITS.commentMax}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          aria-invalid={!!errors.comment}
        />
        {errors.comment && <span className="error">{errors.comment}</span>}
      </div>
      <div className="field">
        <span className="label-text">Security check</span>
        <Turnstile action="review" onToken={setToken} resetKey={resetKey} />
        {errors.captcha && <span className="error">{errors.captcha}</span>}
      </div>
      <button type="submit" className="btn btn-small" disabled={busy}>
        {busy ? 'Sending…' : 'Submit review'}
      </button>
    </form>
  )
}
