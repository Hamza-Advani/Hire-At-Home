import { describe, expect, it } from 'vitest'
import { averageRating, formatRating, ratingLabel, starString, summarizeRatings } from '../../src/lib/rating'

describe('rating calculation', () => {
  it('averages ratings to two decimals', () => {
    expect(averageRating([5, 4])).toBe(4.5)
    expect(averageRating([5, 4, 4])).toBe(4.33)
    expect(averageRating([1, 2, 2])).toBe(1.67)
  })

  it('returns 0 for no ratings', () => {
    expect(averageRating([])).toBe(0)
  })

  it('ignores values outside 1 to 5 and non-integers', () => {
    expect(averageRating([5, 0, 6, 3.5, -1])).toBe(5)
    expect(summarizeRatings([5, 9, 3])).toEqual({ avg: 4, count: 2 })
  })

  it('matches the database rounding (round(avg, 2))', () => {
    // SQL round() rounds half away from zero: avg(4,4,5) = 4.333.. -> 4.33
    expect(averageRating([4, 4, 5])).toBe(4.33)
    expect(averageRating([4, 5, 5])).toBe(4.67)
  })

  it('formats ratings for display', () => {
    expect(formatRating(4)).toBe('4.0')
    expect(formatRating(4.33)).toBe('4.3')
    expect(formatRating(4.67)).toBe('4.7')
  })

  it('builds star strings and accessible labels', () => {
    expect(starString(4.4)).toBe('★★★★☆')
    expect(starString(4.5)).toBe('★★★★★')
    expect(starString(0)).toBe('☆☆☆☆☆')
    expect(starString(9)).toBe('★★★★★')
    expect(ratingLabel(4.5, 2)).toBe('Rated 4.5 out of 5 from 2 reviews')
    expect(ratingLabel(5, 1)).toBe('Rated 5.0 out of 5 from 1 review')
    expect(ratingLabel(0, 0)).toBe('No reviews yet')
  })
})
