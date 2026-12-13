/** Rating helpers. The database computes the stored average; these mirror it. */

/** Average of 1-5 star ratings rounded to 2 decimals, 0 when there are none. */
export function averageRating(ratings: readonly number[]): number {
  const valid = ratings.filter((r) => Number.isInteger(r) && r >= 1 && r <= 5)
  if (valid.length === 0) return 0
  const avg = valid.reduce((sum, r) => sum + r, 0) / valid.length
  return Math.round(avg * 100) / 100
}

/** Display form, e.g. 4.5 -> "4.5", 4 -> "4.0". */
export function formatRating(avg: number): string {
  return (Math.round(avg * 10) / 10).toFixed(1)
}

/** Five-character star string for a rating, rounded to the nearest whole star. */
export function starString(avg: number): string {
  const full = Math.max(0, Math.min(5, Math.round(avg)))
  return '★'.repeat(full) + '☆'.repeat(5 - full)
}

/** Screen-reader friendly label, e.g. "Rated 4.5 out of 5 from 12 reviews". */
export function ratingLabel(avg: number, count: number): string {
  if (count === 0) return 'No reviews yet'
  return `Rated ${formatRating(avg)} out of 5 from ${count} review${count === 1 ? '' : 's'}`
}

/** Summary used for workers, from a list of review ratings. */
export function summarizeRatings(ratings: readonly number[]): { avg: number; count: number } {
  const valid = ratings.filter((r) => Number.isInteger(r) && r >= 1 && r <= 5)
  return { avg: averageRating(valid), count: valid.length }
}
