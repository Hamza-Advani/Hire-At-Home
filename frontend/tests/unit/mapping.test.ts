import { describe, expect, it } from 'vitest'
import { mapBookingRow, mapComplaintRow } from '../../src/lib/account'
import { mapReviewRow, mapWorkerRow } from '../../src/lib/api'

describe('database row mapping', () => {
  it('maps worker rows, with safe defaults', () => {
    const w = mapWorkerRow({
      id: 'w1',
      headline: null,
      bio: null,
      hourly_rate: 500,
      is_available: true,
      rating_avg: '4.33',
      rating_count: null,
      is_sample: null,
      service_id: 4,
      area_id: 6,
      profile: null,
      service_areas: [{ area_id: 7, service_id: 4 }],
    })
    expect(w).toMatchObject({
      fullName: 'HireAtHome worker',
      headline: '',
      ratingAvg: 4.33,
      ratingCount: 0,
      isSample: false,
      serviceAreas: [{ areaId: 7, serviceId: 4 }],
    })
  })

  it('maps booking rows with nested names', () => {
    const b = mapBookingRow({
      id: 'b1',
      employer_id: 'e1',
      worker_id: 'w1',
      status: 'accepted',
      scheduled_for: '2026-12-20T05:00:00Z',
      notes: null,
      service_id: 1,
      area_id: 2,
      created_at: '2026-12-10T05:00:00Z',
      is_sample: true,
      employer: { full_name: 'Ayesha' },
      worker: { profile: { full_name: 'Rashid' } },
    })
    expect(b).toMatchObject({ employerName: 'Ayesha', workerName: 'Rashid', status: 'accepted', isSample: true })
  })

  it('maps reviews and complaints', () => {
    expect(
      mapReviewRow({
        id: 'r1',
        booking_id: 'b1',
        reviewer_id: 'e1',
        reviewee_id: 'w1',
        rating: 5,
        comment: 'Great',
        created_at: '2026-12-10T05:00:00Z',
        is_sample: false,
        reviewer: null,
      }).reviewerName,
    ).toBeNull()
    expect(
      mapComplaintRow({
        id: 'c1',
        reporter_id: 'e1',
        booking_id: null,
        subject: 'Late',
        message: 'Two hours late',
        status: 'open',
        admin_note: null,
        created_at: '2026-12-10T05:00:00Z',
        resolved_at: null,
      }),
    ).toMatchObject({ subject: 'Late', status: 'open', bookingId: null })
  })
})
