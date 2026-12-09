import { formatRating, ratingLabel, starString } from '../lib/rating'

export function StarRating({ avg, count }: { avg: number; count: number }) {
  if (count === 0) return <span className="muted small">No reviews yet</span>
  return (
    <span className="small" aria-label={ratingLabel(avg, count)} role="img">
      <span className="stars" aria-hidden="true">
        {starString(avg)}
      </span>{' '}
      <span aria-hidden="true">
        {formatRating(avg)} ({count})
      </span>
    </span>
  )
}
