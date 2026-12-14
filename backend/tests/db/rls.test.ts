import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { as, createTestDb, createUser } from './harness'

const ADMIN = '00000000-0000-4000-8000-00000000000a'
const EMP1 = '00000000-0000-4000-8000-0000000000e1'
const EMP2 = '00000000-0000-4000-8000-0000000000e2'
const WRK1 = '00000000-0000-4000-8000-0000000000f1'
const WRK2 = '00000000-0000-4000-8000-0000000000f2'
const SNEAKY = '00000000-0000-4000-8000-0000000000b0'

let db: PGlite
let bookingEmp1: string // EMP1 -> WRK1
let bookingEmp2: string // EMP2 -> WRK2

// Each call gets its own slot (a day ahead, 13 hours apart) so test bookings never clash.
let slot = 0
const inOneDay = () => new Date(Date.now() + (24 + 13 * slot++) * 3600 * 1000).toISOString()

async function createBooking(employer: string, worker: string): Promise<string> {
  return as(
    db,
    'service_role',
    null,
    async (tx) => {
      const r = await tx.query<{ id: string }>(
        'select public.create_booking($1, $2, 1, 6, $3, $4) as id',
        [employer, worker, inOneDay(), 'Please come at 10am'],
      )
      return r.rows[0].id
    },
    true,
  )
}

async function setStatus(user: string, booking: string, status: string, commit = true) {
  return as(
    db,
    'authenticated',
    user,
    (tx) => tx.query('select public.update_booking_status($1, $2)', [booking, status]),
    commit,
  )
}

beforeAll(async () => {
  db = await createTestDb()
  await createUser(db, ADMIN, 'admin@example.com', { role: 'employer', full_name: 'Site Admin' })
  await createUser(db, EMP1, 'emp1@example.com', { role: 'employer', full_name: 'Ayesha Khan' })
  await createUser(db, EMP2, 'emp2@example.com', { role: 'employer', full_name: 'Bilal Ahmed' })
  await createUser(db, WRK1, 'wrk1@example.com', { role: 'worker', full_name: 'Rashid Ali' })
  await createUser(db, WRK2, 'wrk2@example.com', { role: 'worker', full_name: 'Nasreen Bibi' })
  // Someone trying to self-assign admin at sign-up.
  await createUser(db, SNEAKY, 'sneaky@example.com', { role: 'admin', full_name: 'Not Admin' })

  await db.exec(`
    update public.profiles set role = 'admin' where id = '${ADMIN}';
    update public.profiles set phone = '0300-1111111' where id = '${WRK1}';
    update public.profiles set phone = '0300-2222222' where id = '${WRK2}';
    update public.worker_profiles set headline = 'Experienced cook', hourly_rate = 500, service_id = 4, area_id = 6;
  `)

  bookingEmp1 = await createBooking(EMP1, WRK1)
  bookingEmp2 = await createBooking(EMP2, WRK2)
}, 60_000)

afterAll(async () => {
  await db?.close()
})

describe('reference data', () => {
  it('seeds the 40 Karachi areas across the six zones', async () => {
    const areas = await db.query<{ n: number }>('select count(*)::int as n from public.areas')
    expect(areas.rows[0].n).toBe(40)
    const zones = await db.query<{ zone: string }>('select distinct zone from public.areas order by zone')
    expect(zones.rows.map((r) => r.zone)).toEqual([
      'Karachi Central',
      'Karachi East',
      'Karachi South',
      'Karachi West',
      'Korangi',
      'Malir',
    ])
  })

  it('does not seed unconfirmed places', async () => {
    const r = await db.query<{ n: number }>(
      `select count(*)::int as n from public.areas
       where name in ('Tempis', 'Jabar', 'Potential Akai Restaurant')`,
    )
    expect(r.rows[0].n).toBe(0)
  })

  it('seeds the fourteen categories, old six renamed in place', async () => {
    const r = await db.query<{ name: string }>('select name from public.services order by id')
    expect(r.rows.map((x) => x.name)).toEqual([
      'Maid',
      'Driver',
      'Skilled',
      'Cook',
      'Nanny',
      'Cleaner',
      'Gardener',
      'Laundry',
      'Elder care',
      'Electrician',
      'Plumber',
      'Carpenter',
      'Painter',
      'AC technician',
    ])
  })
})

describe('sign-up trigger', () => {
  it('creates profiles and worker profiles from metadata', async () => {
    const r = await db.query<{ id: string; role: string }>(
      'select id, role from public.profiles order by id',
    )
    const roles = Object.fromEntries(r.rows.map((x) => [x.id, x.role]))
    expect(roles[EMP1]).toBe('employer')
    expect(roles[WRK1]).toBe('worker')
    const wp = await db.query('select 1 from public.worker_profiles where id = $1', [WRK1])
    expect(wp.rows).toHaveLength(1)
  })

  it('never lets a user self-assign the admin role', async () => {
    const r = await db.query<{ role: string }>('select role from public.profiles where id = $1', [SNEAKY])
    expect(r.rows[0].role).toBe('employer')
  })
})

describe('bookings privacy', () => {
  it('an employer cannot read another employer’s booking', async () => {
    const rows = await as(db, 'authenticated', EMP1, async (tx) => {
      const r = await tx.query<{ id: string }>('select id from public.bookings')
      return r.rows.map((x) => x.id)
    })
    expect(rows).toContain(bookingEmp1)
    expect(rows).not.toContain(bookingEmp2)
  })

  it('a worker sees only their own bookings', async () => {
    const rows = await as(db, 'authenticated', WRK2, async (tx) => {
      const r = await tx.query<{ id: string }>('select id from public.bookings')
      return r.rows.map((x) => x.id)
    })
    expect(rows).toEqual([bookingEmp2])
  })

  it('anonymous visitors cannot read bookings', async () => {
    await expect(
      as(db, 'anon', null, (tx) => tx.query('select id from public.bookings')),
    ).rejects.toThrow(/permission denied/)
  })

  it('clients cannot insert bookings directly or call create_booking', async () => {
    await expect(
      as(db, 'authenticated', EMP1, (tx) =>
        tx.query(
          `insert into public.bookings (employer_id, worker_id, scheduled_for) values ($1, $2, now() + interval '1 day')`,
          [EMP1, WRK2],
        ),
      ),
    ).rejects.toThrow(/permission denied/)
    await expect(
      as(db, 'authenticated', EMP1, (tx) =>
        tx.query('select public.create_booking($1, $2, 1, 1, $3, null)', [EMP1, WRK2, inOneDay()]),
      ),
    ).rejects.toThrow(/permission denied/)
  })

  it('hiring_history shows an employer only their own past workers', async () => {
    const rows = await as(db, 'authenticated', EMP1, async (tx) => {
      const r = await tx.query<{ worker_id: string }>('select worker_id from public.hiring_history')
      return r.rows.map((x) => x.worker_id)
    })
    expect(rows).toEqual([WRK1])
  })
})

describe('phone privacy', () => {
  it('a worker cannot read another worker’s phone', async () => {
    await expect(
      as(db, 'authenticated', WRK1, (tx) =>
        tx.query('select phone from public.profiles where id = $1', [WRK2]),
      ),
    ).rejects.toThrow(/permission denied/)
  })

  it('booking_contact_phone gives a worker nothing', async () => {
    const phone = await as(db, 'authenticated', WRK1, async (tx) => {
      const r = await tx.query<{ p: string | null }>('select public.booking_contact_phone($1) as p', [
        bookingEmp2,
      ])
      return r.rows[0].p
    })
    expect(phone).toBeNull()
  })

  it('reveals the phone to the employer only after the booking is accepted', async () => {
    const before = await as(db, 'authenticated', EMP1, async (tx) => {
      const r = await tx.query<{ p: string | null }>('select public.booking_contact_phone($1) as p', [
        bookingEmp1,
      ])
      return r.rows[0].p
    })
    expect(before).toBeNull()

    await setStatus(WRK1, bookingEmp1, 'accepted')

    const after = await as(db, 'authenticated', EMP1, async (tx) => {
      const r = await tx.query<{ p: string | null }>('select public.booking_contact_phone($1) as p', [
        bookingEmp1,
      ])
      return r.rows[0].p
    })
    expect(after).toBe('0300-1111111')

    const otherEmployer = await as(db, 'authenticated', EMP2, async (tx) => {
      const r = await tx.query<{ p: string | null }>('select public.booking_contact_phone($1) as p', [
        bookingEmp1,
      ])
      return r.rows[0].p
    })
    expect(otherEmployer).toBeNull()
  })

  it('a user can read their own phone through get_my_profile', async () => {
    const phone = await as(db, 'authenticated', WRK2, async (tx) => {
      const r = await tx.query<{ phone: string }>('select phone from public.get_my_profile()')
      return r.rows[0].phone
    })
    expect(phone).toBe('0300-2222222')
  })
})

describe('booking status flow', () => {
  it('only the worker can accept, and cancelling is blocked after acceptance', async () => {
    const b = await createBooking(EMP2, WRK1)
    await expect(setStatus(EMP2, b, 'accepted', false)).rejects.toThrow(/Only the worker/)
    await setStatus(WRK1, b, 'accepted')
    await expect(setStatus(EMP2, b, 'cancelled', false)).rejects.toThrow(/before it is accepted/)
  })

  it('a different worker cannot accept or decline someone else’s request', async () => {
    const b = await createBooking(EMP1, WRK1)
    // WRK2 is not a party to the booking: RLS hides it, so the update cannot happen.
    await expect(setStatus(WRK2, b, 'accepted', false)).rejects.toThrow()
    await expect(setStatus(WRK2, b, 'declined', false)).rejects.toThrow()
    const r = await db.query<{ status: string }>('select status from public.bookings where id = $1', [b])
    expect(r.rows[0].status).toBe('requested')
  })

  it('the employer can cancel a request before it is accepted', async () => {
    const b = await createBooking(EMP1, WRK2)
    await setStatus(EMP1, b, 'cancelled')
    const r = await db.query<{ status: string }>('select status from public.bookings where id = $1', [b])
    expect(r.rows[0].status).toBe('cancelled')
  })

  it('rejects a second pending request to the same worker', async () => {
    const b = await createBooking(EMP2, WRK1).catch((e: Error) => e)
    // EMP2 -> WRK1 was accepted above, so a new request is allowed once.
    expect(typeof b).toBe('string')
    await expect(createBooking(EMP2, WRK1)).rejects.toThrow(/already have a pending request/)
  })
})

describe('reviews', () => {
  it('cannot be written before the booking is completed', async () => {
    await expect(
      as(db, 'service_role', null, (tx) =>
        tx.query('select public.submit_review($1, $2, 5, $3)', [EMP2, bookingEmp2, 'Great']),
      ),
    ).rejects.toThrow(/after the booking is completed/)
  })

  it('both sides can review once after completion, and the rating updates', async () => {
    await setStatus(WRK1, bookingEmp1, 'completed')
    await as(
      db,
      'service_role',
      null,
      (tx) => tx.query('select public.submit_review($1, $2, 4, $3)', [EMP1, bookingEmp1, 'On time']),
      true,
    )
    await as(
      db,
      'service_role',
      null,
      (tx) => tx.query('select public.submit_review($1, $2, 5, $3)', [WRK1, bookingEmp1, 'Kind family']),
      true,
    )
    await expect(
      as(db, 'service_role', null, (tx) =>
        tx.query('select public.submit_review($1, $2, 1, null)', [EMP1, bookingEmp1]),
      ),
    ).rejects.toThrow(/already reviewed/)

    const r = await db.query<{ rating_avg: string; rating_count: number }>(
      'select rating_avg::text, rating_count from public.worker_profiles where id = $1',
      [WRK1],
    )
    expect(r.rows[0]).toEqual({ rating_avg: '4.00', rating_count: 1 })
  })

  it('a stranger to the booking cannot review it', async () => {
    await expect(
      as(db, 'service_role', null, (tx) =>
        tx.query('select public.submit_review($1, $2, 5, null)', [EMP2, bookingEmp1]),
      ),
    ).rejects.toThrow(/Booking not found/)
  })

  it('reviews are publicly readable but not directly writable', async () => {
    const n = await as(db, 'anon', null, async (tx) => {
      const r = await tx.query<{ n: number }>('select count(*)::int as n from public.reviews')
      return r.rows[0].n
    })
    expect(n).toBe(2)
    await expect(
      as(db, 'authenticated', EMP1, (tx) =>
        tx.query(
          'insert into public.reviews (booking_id, reviewer_id, reviewee_id, rating) values ($1, $2, $3, 5)',
          [bookingEmp1, EMP1, WRK1],
        ),
      ),
    ).rejects.toThrow(/permission denied/)
  })
})

describe('areas and services management', () => {
  it('a non-admin cannot insert areas', async () => {
    await expect(
      as(db, 'authenticated', EMP1, (tx) =>
        tx.query(`insert into public.areas (name, zone, lat, lng) values ('Fake Town', 'Malir', 24.9, 67.1)`),
      ),
    ).rejects.toThrow(/row-level security/)
  })

  it('an admin can insert areas and services', async () => {
    await as(db, 'authenticated', ADMIN, async (tx) => {
      await tx.query(`insert into public.areas (name, zone, lat, lng) values ('Test Town', 'Malir', 24.9, 67.1)`)
      await tx.query(`insert into public.services (name, slug) values ('Tailor', 'tailor')`)
    })
  })

  it('anonymous visitors cannot modify services', async () => {
    await expect(
      as(db, 'anon', null, (tx) => tx.query(`delete from public.services where id = 1`)),
    ).rejects.toThrow(/permission denied/)
  })
})

describe('complaints', () => {
  it('reporters see their own complaints and only admins resolve them', async () => {
    const id = await as(
      db,
      'service_role',
      null,
      async (tx) => {
        const r = await tx.query<{ id: string }>(
          'select public.submit_complaint($1, $2, $3, $4) as id',
          [EMP1, bookingEmp1, 'Late arrival', 'The worker arrived two hours late.'],
        )
        return r.rows[0].id
      },
      true,
    )

    const seenByOther = await as(db, 'authenticated', EMP2, async (tx) => {
      const r = await tx.query('select id from public.complaints')
      return r.rows.length
    })
    expect(seenByOther).toBe(0)

    await expect(
      as(db, 'authenticated', EMP1, (tx) =>
        tx.query(`select public.admin_resolve_complaint($1, 'resolved', 'self-resolved')`, [id]),
      ),
    ).rejects.toThrow(/Admins only/)

    await as(
      db,
      'authenticated',
      ADMIN,
      (tx) => tx.query(`select public.admin_resolve_complaint($1, 'resolved', 'Spoke to both')`, [id]),
      true,
    )
    const r = await db.query<{ status: string }>('select status from public.complaints where id = $1', [id])
    expect(r.rows[0].status).toBe('resolved')
  })

  it('cannot attach a complaint to someone else’s booking', async () => {
    await expect(
      as(db, 'service_role', null, (tx) =>
        tx.query('select public.submit_complaint($1, $2, $3, $4)', [
          EMP2,
          bookingEmp1,
          'Not mine',
          'This booking is not mine at all.',
        ]),
      ),
    ).rejects.toThrow(/Booking not found/)
  })
})

describe('admin role management', () => {
  it('non-admins cannot change roles or list users', async () => {
    await expect(
      as(db, 'authenticated', EMP1, (tx) => tx.query(`select public.admin_set_role($1, 'admin')`, [EMP1])),
    ).rejects.toThrow(/Admins only/)
    await expect(
      as(db, 'authenticated', EMP1, (tx) => tx.query('select * from public.admin_list_users()')),
    ).rejects.toThrow(/Admins only/)
  })

  it('users cannot update their own role column', async () => {
    await expect(
      as(db, 'authenticated', EMP1, (tx) =>
        tx.query(`update public.profiles set role = 'admin' where id = $1`, [EMP1]),
      ),
    ).rejects.toThrow(/permission denied/)
  })

  it('an admin can list users and set roles', async () => {
    const emails = await as(db, 'authenticated', ADMIN, async (tx) => {
      await tx.query(`select public.admin_set_role($1, 'worker')`, [EMP2])
      const r = await tx.query<{ email: string }>('select email from public.admin_list_users()')
      return r.rows.map((x) => x.email)
    })
    expect(emails).toContain('emp1@example.com')
  })
})

describe('favourites', () => {
  it('employers manage only their own favourites', async () => {
    await as(
      db,
      'authenticated',
      EMP1,
      (tx) => tx.query('insert into public.favourites (employer_id, worker_id) values ($1, $2)', [EMP1, WRK1]),
      true,
    )
    await expect(
      as(db, 'authenticated', EMP2, (tx) =>
        tx.query('insert into public.favourites (employer_id, worker_id) values ($1, $2)', [EMP1, WRK2]),
      ),
    ).rejects.toThrow(/row-level security/)
    const seen = await as(db, 'authenticated', EMP2, async (tx) => {
      const r = await tx.query('select * from public.favourites')
      return r.rows.length
    })
    expect(seen).toBe(0)
  })
})

describe('availability', () => {
  it('workers edit only their own availability', async () => {
    await as(db, 'authenticated', WRK1, (tx) =>
      tx.query(`insert into public.availability (worker_id, day, start_time, end_time) values ($1, 1, '09:00', '17:00')`, [WRK1]),
    )
    await expect(
      as(db, 'authenticated', WRK1, (tx) =>
        tx.query(`insert into public.availability (worker_id, day, start_time, end_time) values ($1, 1, '09:00', '17:00')`, [WRK2]),
      ),
    ).rejects.toThrow(/row-level security/)
    await expect(
      as(db, 'authenticated', WRK1, (tx) =>
        tx.query(`insert into public.availability (worker_id, day, start_time, end_time) values ($1, 2, '17:00', '09:00')`, [WRK1]),
      ),
    ).rejects.toThrow(/availability_window_valid/)
  })
})

describe('rate limits', () => {
  it('allows 5 OTP requests per 15 minutes per email, then blocks', async () => {
    const results = await as(db, 'service_role', null, async (tx) => {
      const out: boolean[] = []
      for (let i = 0; i < 6; i++) {
        const r = await tx.query<{ ok: boolean }>(
          `select public.check_rate_limit('someone@example.com', 'otp', 5, 900) as ok`,
        )
        out.push(r.rows[0].ok)
      }
      return out
    })
    expect(results).toEqual([true, true, true, true, true, false])
  })

  it('is not callable by clients', async () => {
    await expect(
      as(db, 'authenticated', EMP1, (tx) =>
        tx.query(`select public.check_rate_limit('x', 'otp', 5, 900)`),
      ),
    ).rejects.toThrow(/permission denied/)
  })
})

describe('input validation', () => {
  it('rejects badly formatted phone numbers', async () => {
    await expect(
      as(db, 'authenticated', EMP1, (tx) =>
        tx.query(`update public.profiles set phone = '12345' where id = $1`, [EMP1]),
      ),
    ).rejects.toThrow(/profiles_phone_format/)
  })

  it('rejects out-of-range hourly rates', async () => {
    await expect(
      as(db, 'authenticated', WRK1, (tx) =>
        tx.query(`update public.worker_profiles set hourly_rate = 5 where id = $1`, [WRK1]),
      ),
    ).rejects.toThrow(/worker_profiles_rate_range/)
  })

  it('workers cannot edit their own rating', async () => {
    await expect(
      as(db, 'authenticated', WRK1, (tx) =>
        tx.query(`update public.worker_profiles set rating_avg = 5 where id = $1`, [WRK1]),
      ),
    ).rejects.toThrow(/permission denied/)
  })
})
