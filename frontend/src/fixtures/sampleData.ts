/**
 * SAMPLE DATA: fictional people for demonstration only.
 *
 * Used in two places:
 *  - backend/scripts/seed.ts inserts these into Supabase with is_sample = true;
 *  - local test builds (no Supabase) show them read-only.
 *
 * Everything is generated deterministically from the lists below, so ids and
 * values never change between runs and the seed stays idempotent. Names are
 * invented; phone numbers use the unallocated 0399 prefix so they cannot reach
 * anyone; there are no addresses. An admin can hide or remove all of it
 * before real users join (Admin, Sample data).
 */
import { AREAS } from '../data/areas'
import type { AvailabilityWindow, EmploymentType, Review, WorkerSummary } from '../lib/types'

export interface SampleWorker
  extends Omit<WorkerSummary, 'ratingAvg' | 'ratingCount' | 'employersConfirmed' | 'availableDays'> {
  email: string
  phone: string
  availability: AvailabilityWindow[]
}

export interface SampleBooking {
  id: string
  employerId: string
  workerId: string
  daysAgo: number
  hour: number
  durationHours: number
}

const pad = (n: number, width: number) => String(n).padStart(width, '0')
const workerId = (i: number) => `5a3e0000-0000-4000-8000-${pad(i, 12)}`

/* ------------------------------------------------------------------ */
/* Workers                                                             */
/* ------------------------------------------------------------------ */

// 60 invented first and last names (female-majority list for home help, a
// mix of common Karachi surnames). No real person is meant.
const FIRST = [
  'Shazia', 'Imran', 'Rukhsana', 'Asif', 'Rubina', 'Akram', 'Farhana', 'Nasreen', 'Saima', 'Bilal',
  'Kulsoom', 'Tariq', 'Parveen', 'Junaid', 'Shabana', 'Kamran', 'Nusrat', 'Waseem', 'Samina', 'Faisal',
  'Zubaida', 'Naveed', 'Gulnaz', 'Rashid', 'Tahira', 'Arif', 'Yasmeen', 'Sajid', 'Haleema', 'Adnan',
  'Mehrunnisa', 'Shahid', 'Bushra', 'Irfan', 'Najma', 'Khalid', 'Sughra', 'Zahid', 'Ruqaiya', 'Hamid',
  'Fozia', 'Nadeem', 'Jameela', 'Rizwan', 'Musarrat', 'Danish', 'Kausar', 'Owais', 'Shamim', 'Sohail',
  'Riffat', 'Azhar', 'Nighat', 'Usman', 'Tabassum', 'Babar', 'Sadia', 'Jawad', 'Ishrat', 'Murtaza',
]
const LAST = [
  'Parveen', 'Qureshi', 'Bibi', 'Mehmood', 'Bano', 'Khan', 'Hussain', 'Akhtar', 'Rauf', 'Siddiqui',
  'Baloch', 'Shaikh', 'Memon', 'Ansari', 'Abbasi', 'Rajput', 'Javed', 'Chandio', 'Malik', 'Soomro',
]

// Category id for worker i (1-based). Worker 1 stays a cook and the list
// weights the common categories (maid, driver, cook, nanny) more heavily.
const CATEGORY_CYCLE = [4, 2, 5, 10, 1, 1, 6, 8, 2, 4, 3, 9, 1, 7, 5, 11, 2, 12, 13, 14]

const SKILLS: Record<number, string[]> = {
  1: ['Cleaning', 'Laundry', 'Ironing', 'Dishes', 'Kitchen help'],
  2: ['School run', 'Office pick-up', 'Long drive', 'Automatic and manual'],
  3: ['Handyman', 'Furniture assembly', 'Minor repairs'],
  4: ['Desi cooking', 'Biryani', 'Tiffin', 'Baking', 'Event cooking'],
  5: ['Toddlers', 'Homework help', 'First aid', 'Night care'],
  6: ['Deep cleaning', 'Office cleaning', 'Kitchen degreasing', 'Sofa cleaning'],
  7: ['Lawn care', 'Potted plants', 'Rooftop gardens'],
  8: ['Washing', 'Ironing', 'Folding', 'Dry-clean drop-off'],
  9: ['Companionship', 'Medicine reminders', 'Mobility help', 'Meals for elders'],
  10: ['Wiring', 'UPS installation', 'Fans and lights', 'DB boards'],
  11: ['Leak repair', 'Water tanks', 'Motors', 'Bathroom fittings'],
  12: ['Door repair', 'Furniture repair', 'Cabinets'],
  13: ['Interior paint', 'Exterior paint', 'Touch-ups'],
  14: ['Split AC service', 'Gas refill', 'Installation', 'Inverter AC'],
}

const HEADLINE: Record<number, string> = {
  1: 'Part-time maid for cleaning and laundry',
  2: 'Family and school-run driver',
  3: 'Handyman for small repairs',
  4: 'Home cook for desi meals',
  5: 'Caring nanny for young children',
  6: 'Deep cleaning for homes and offices',
  7: 'Gardener for lawns and rooftops',
  8: 'Laundry and ironing at home',
  9: 'Gentle carer for elders',
  10: 'Electrician for wiring and UPS',
  11: 'Plumber for leaks and tanks',
  12: 'Carpenter for doors and furniture',
  13: 'Painter for rooms and walls',
  14: 'AC technician for servicing and gas',
}

const LANGUAGE_SETS = [
  ['Urdu'],
  ['Urdu', 'Sindhi'],
  ['Urdu', 'Punjabi'],
  ['Urdu', 'Pashto'],
  ['Urdu', 'English'],
  ['Urdu', 'Balochi'],
]

const SHIFTS = ['Morning (8 AM – 1 PM)', 'Evening (2 PM – 7 PM)', 'Full day (9 AM – 6 PM)']
const SHIFT_HOURS: Array<[string, string]> = [
  ['08:00', '13:00'],
  ['14:00', '19:00'],
  ['09:00', '18:00'],
]

// Day patterns (0 = Sunday). Varied so the Monday and Weekends filters matter.
const DAY_PATTERNS = [
  [1, 2, 3, 5],
  [1, 3, 6],
  [2, 4, 5],
  [1, 2, 3, 4, 5],
  [0, 6],
  [1, 2, 4, 6],
  [3, 4, 5, 6, 0],
]

function makeWorker(i: number): SampleWorker {
  const first = FIRST[i - 1]
  const last = LAST[(i * 7) % LAST.length]
  const category = CATEGORY_CYCLE[(i - 1) % CATEGORY_CYCLE.length]
  const area = AREAS[(i * 17) % AREAS.length]
  const extraArea = AREAS[(i * 17 + 3) % AREAS.length]
  const shift = i % 3
  const [start, end] = SHIFT_HOURS[shift]
  const days = DAY_PATTERNS[i % DAY_PATTERNS.length]
  const skills = SKILLS[category]
  return {
    id: workerId(i),
    email: `sample.worker${pad(i, 2)}@example.com`,
    phone: `0399-${pad(i, 7)}`,
    fullName: `${first} ${last} (Sample)`,
    slug: `${first.toLowerCase()}-${last[0].toLowerCase()}-${i}`,
    headline: HEADLINE[category],
    bio: `${first} has ${((i * 3) % 10) + 1} years of experience and works in ${area.name} and nearby areas. Fictional sample profile.`,
    serviceId: category,
    areaId: area.id,
    hourlyRate: 300 + ((i * 70) % 900),
    // Worker 6 is the "not taking bookings" example used by the E2E tests.
    isAvailable: i !== 6 && i % 11 !== 0,
    isSample: true,
    serviceAreas: [{ areaId: extraArea.id, serviceId: category }],
    experienceYears: ((i * 3) % 10) + 1,
    employmentType: (i % 4 === 0 ? 'full_time' : 'part_time') as EmploymentType,
    skills: skills.slice(0, 2 + (i % (skills.length - 1))),
    languages: LANGUAGE_SETS[i % LANGUAGE_SETS.length],
    shift: SHIFTS[shift],
    phoneVerified: i % 3 !== 0,
    availability: days.map((day) => ({ day, startTime: start, endTime: end })),
  }
}

export const SAMPLE_WORKERS: SampleWorker[] = Array.from({ length: 60 }, (_, k) => makeWorker(k + 1))

/* ------------------------------------------------------------------ */
/* Households, bookings and reviews                                    */
/* ------------------------------------------------------------------ */

const HOUSEHOLD_NAMES = [
  'Sana Ahmed', 'Zainab Ali', 'Ayesha Khan', 'Hamid Raza', 'Mariam Iqbal', 'Omar Farooq',
  'Hina Shah', 'Fahad Aziz', 'Amna Tariq', 'Saad Hasan', 'Rabia Noor', 'Ali Haider',
]

export const SAMPLE_EMPLOYERS = HOUSEHOLD_NAMES.map((name, k) => ({
  id: `5a3e0000-0000-4000-8000-0000000000${(0xe1 + k).toString(16)}`,
  email: `sample.employer${pad(k + 1, 2)}@example.com`,
  fullName: `${name} (Sample)`,
}))

// 70 completed bookings: one for every worker, plus a second for workers 1-10.
export const SAMPLE_BOOKINGS: SampleBooking[] = Array.from({ length: 70 }, (_, k) => ({
  id: `5a3e0000-0000-4000-8000-0000000b${pad(k + 1, 4)}`,
  employerId: SAMPLE_EMPLOYERS[(k * 5) % SAMPLE_EMPLOYERS.length].id,
  workerId: workerId((k % 60) + 1),
  daysAgo: 5 + ((k * 11) % 80),
  hour: [8, 9, 11, 14, 16][k % 5],
  durationHours: [4, 4, 3, 5, 8][k % 5],
}))

// Ratings kept between 3.8 and 5.0 per worker: a single review is 4 or 5, and
// a 3 only ever appears as a second review next to a 5.
const FIRST_RATINGS = [5, 5, 4, 5, 4, 5, 5, 4, 5, 5]
const SECOND_RATINGS = [3, 4, 5, 5, 4, 5, 4, 5, 5, 4]

const WORKER_TAG_SETS = [
  ['Punctual', 'Careful'],
  ['Clean work'],
  ['Punctual', 'Friendly'],
  ['Careful', 'Clean work'],
  ['Friendly'],
  ['Punctual', 'Careful', 'Clean work'],
]

const COMMENTS: Record<number, string[]> = {
  5: [
    'Punctual and very careful with the kids. Would book again.',
    'Hard-working and honest. Clear communication.',
    'Excellent work, left everything spotless.',
    'Very reliable, came on time every day.',
  ],
  4: [
    'Good work overall, arrived a little late on the first day.',
    'Polite and capable. Fair rate.',
    'Did a neat job, needed a few reminders.',
  ],
  3: ['Work was fine but we had to explain things twice.'],
}

const HOUSEHOLD_COMMENTS = [
  'Clear instructions and respectful family. Paid on time.',
  'Kind household, safe and calm home.',
  'Explained the work well and paid on time.',
]

/** "Sana Ahmed (Sample)" -> "Sana A.", the way public reviews show names. */
const shortName = (full: string) => {
  const [first, ...rest] = full.replace(/\s*\(Sample\)$/, '').split(' ')
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first
}

const reviewDate = (b: SampleBooking) => new Date(Date.UTC(2026, 11, 10 - b.daysAgo, 12)).toISOString()

const workerReviews: Review[] = SAMPLE_BOOKINGS.map((b, k) => {
  const rating = k < 60 ? FIRST_RATINGS[k % FIRST_RATINGS.length] : SECOND_RATINGS[k - 60]
  const options = COMMENTS[rating]
  return {
    id: `5a3e0000-0000-4000-8000-0000000c${pad(k + 1, 4)}`,
    bookingId: b.id,
    reviewerId: b.employerId,
    revieweeId: b.workerId,
    reviewerName: shortName(SAMPLE_EMPLOYERS.find((e) => e.id === b.employerId)!.fullName),
    rating,
    comment: options[k % options.length],
    createdAt: reviewDate(b),
    isSample: true,
    tags: rating >= 4 ? WORKER_TAG_SETS[k % WORKER_TAG_SETS.length] : [],
  }
})

// Ten workers also rated their household (two-sided reviews).
const householdReviews: Review[] = SAMPLE_BOOKINGS.slice(0, 10).map((b, k) => ({
  id: `5a3e0000-0000-4000-8000-0000000d${pad(k + 1, 4)}`,
  bookingId: b.id,
  reviewerId: b.workerId,
  revieweeId: b.employerId,
  reviewerName: shortName(SAMPLE_WORKERS.find((w) => w.id === b.workerId)!.fullName),
  rating: k % 4 === 3 ? 4 : 5,
  comment: HOUSEHOLD_COMMENTS[k % HOUSEHOLD_COMMENTS.length],
  createdAt: reviewDate(b),
  isSample: true,
  tags: [['Clear instructions', 'Respectful'], ['On time'], ['Safe home', 'Respectful']][k % 3],
}))

/** 80 reviews: 70 households rating workers, 10 workers rating households. */
export const SAMPLE_REVIEWS: Review[] = [...workerReviews, ...householdReviews]
