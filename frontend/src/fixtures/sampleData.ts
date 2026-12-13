/**
 * SAMPLE DATA: fictional people for demonstration only.
 *
 * Used in two places:
 *  - scripts/seed.ts inserts these into Supabase with is_sample = true;
 *  - demo mode (no Supabase key configured) shows them read-only.
 *
 * Names are invented. Phone numbers use the unallocated 0399 prefix so they
 * cannot reach a real person. All of this is removed before real users join
 * (supabase/scripts/remove_sample_data.sql).
 */
import type { AvailabilityWindow, Review, WorkerSummary } from '../lib/types'

export interface SampleWorker extends Omit<WorkerSummary, 'ratingAvg' | 'ratingCount'> {
  email: string
  phone: string
  availability: AvailabilityWindow[]
}

const weekdays = (start: string, end: string): AvailabilityWindow[] =>
  [1, 2, 3, 4, 5].map((day) => ({ day, startTime: start, endTime: end }))

export const SAMPLE_WORKERS: SampleWorker[] = [
  {
    id: '5a3e0000-0000-4000-8000-000000000001',
    email: 'sample.worker01@example.com',
    phone: '0399-0000001',
    fullName: 'Shazia Parveen (Sample)',
    headline: 'Home cook for desi meals and tiffin',
    bio: 'Ten years cooking for families. Daily lunch and dinner, biryani, karahi and light meals for elders.',
    serviceId: 4,
    areaId: 14,
    hourlyRate: 600,
    isAvailable: true,
    isSample: true,
    serviceAreas: [{ areaId: 15, serviceId: 4 }],
    availability: weekdays('09:00', '15:00'),
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000002',
    email: 'sample.worker02@example.com',
    phone: '0399-0000002',
    fullName: 'Imran Qureshi (Sample)',
    headline: 'Family and school-run driver',
    bio: 'Holds a valid LTV licence. Knows Clifton, DHA and Saddar routes well. Available for monthly hire.',
    serviceId: 2,
    areaId: 6,
    hourlyRate: 450,
    isAvailable: true,
    isSample: true,
    serviceAreas: [
      { areaId: 4, serviceId: 2 },
      { areaId: 5, serviceId: 2 },
    ],
    availability: [...weekdays('07:00', '17:00'), { day: 6, startTime: '09:00', endTime: '13:00' }],
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000003',
    email: 'sample.worker03@example.com',
    phone: '0399-0000003',
    fullName: 'Rukhsana Bibi (Sample)',
    headline: 'Experienced nanny for toddlers',
    bio: 'Looks after children aged one to six. Patient, punctual and trained in basic first aid.',
    serviceId: 5,
    areaId: 23,
    hourlyRate: 500,
    isAvailable: true,
    isSample: true,
    serviceAreas: [{ areaId: 22, serviceId: 5 }],
    availability: weekdays('08:00', '18:00'),
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000004',
    email: 'sample.worker04@example.com',
    phone: '0399-0000004',
    fullName: 'Asif Mehmood (Sample)',
    headline: 'Electrician and AC repair',
    bio: 'Wiring, UPS installation, fan and split AC servicing. Brings his own tools.',
    serviceId: 3,
    areaId: 27,
    hourlyRate: 900,
    isAvailable: true,
    isSample: true,
    serviceAreas: [
      { areaId: 24, serviceId: 3 },
      { areaId: 26, serviceId: 3 },
    ],
    availability: [...weekdays('10:00', '19:00'), { day: 6, startTime: '10:00', endTime: '16:00' }],
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000005',
    email: 'sample.worker05@example.com',
    phone: '0399-0000005',
    fullName: 'Nasreen Akhtar (Sample)',
    headline: 'House cleaning and laundry',
    bio: 'Daily or weekly cleaning, washing and ironing. Works carefully around elderly family members.',
    serviceId: 1,
    areaId: 16,
    hourlyRate: 350,
    isAvailable: true,
    isSample: true,
    serviceAreas: [
      { areaId: 17, serviceId: 1 },
      { areaId: 18, serviceId: 1 },
    ],
    availability: weekdays('08:00', '13:00'),
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000006',
    email: 'sample.worker06@example.com',
    phone: '0399-0000006',
    fullName: 'Kashif Baloch (Sample)',
    headline: 'Plumber for leaks, fittings and tanks',
    bio: 'Fixes leaks, motors and water tanks. Fast call-outs in Lyari and Saddar.',
    serviceId: 3,
    areaId: 8,
    hourlyRate: 700,
    isAvailable: false,
    isSample: true,
    serviceAreas: [{ areaId: 7, serviceId: 3 }],
    availability: [{ day: 6, startTime: '09:00', endTime: '17:00' }],
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000007',
    email: 'sample.worker07@example.com',
    phone: '0399-0000007',
    fullName: 'Farhan Siddiqui (Sample)',
    headline: 'Shop helper and stock keeper',
    bio: 'Experienced at Bolton Market and Jodia Bazaar wholesale shops. Counts stock and handles deliveries.',
    serviceId: 6,
    areaId: 1,
    hourlyRate: 300,
    isAvailable: true,
    isSample: true,
    serviceAreas: [{ areaId: 2, serviceId: 6 }],
    availability: [...weekdays('10:00', '20:00'), { day: 6, startTime: '10:00', endTime: '20:00' }],
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000008',
    email: 'sample.worker08@example.com',
    phone: '0399-0000008',
    fullName: 'Zubair Khan (Sample)',
    headline: 'Office driver with own licence',
    bio: 'Drives for small offices. Comfortable with long routes to Korangi industrial area and Landhi.',
    serviceId: 2,
    areaId: 38,
    hourlyRate: 400,
    isAvailable: true,
    isSample: true,
    serviceAreas: [{ areaId: 39, serviceId: 2 }],
    availability: weekdays('08:00', '18:00'),
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000009',
    email: 'sample.worker09@example.com',
    phone: '0399-0000009',
    fullName: 'Saima Rauf (Sample)',
    headline: 'Cook for small events and dawats',
    bio: 'Cooks for gatherings of up to 40 people. Specialises in pulao, haleem and desserts.',
    serviceId: 4,
    areaId: 35,
    hourlyRate: 800,
    isAvailable: true,
    isSample: true,
    serviceAreas: [{ areaId: 36, serviceId: 4 }],
    availability: [
      { day: 5, startTime: '12:00', endTime: '22:00' },
      { day: 6, startTime: '10:00', endTime: '22:00' },
      { day: 0, startTime: '10:00', endTime: '22:00' },
    ],
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000010',
    email: 'sample.worker10@example.com',
    phone: '0399-0000010',
    fullName: 'Tariq Hussain (Sample)',
    headline: 'Carpenter and furniture repair',
    bio: 'Repairs doors, cupboards and beds. Also fits kitchen shelves and curtain rods.',
    serviceId: 3,
    areaId: 31,
    hourlyRate: 650,
    isAvailable: true,
    isSample: true,
    serviceAreas: [{ areaId: 30, serviceId: 3 }],
    availability: weekdays('09:00', '17:00'),
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000011',
    email: 'sample.worker11@example.com',
    phone: '0399-0000011',
    fullName: 'Ghazala Noor (Sample)',
    headline: 'Live-out house help for chores',
    bio: 'Sweeping, mopping, dishes and kitchen help. Prefers morning shifts.',
    serviceId: 1,
    areaId: 40,
    hourlyRate: 300,
    isAvailable: true,
    isSample: true,
    serviceAreas: [],
    availability: weekdays('07:00', '12:00'),
  },
  {
    id: '5a3e0000-0000-4000-8000-000000000012',
    email: 'sample.worker12@example.com',
    phone: '0399-0000012',
    fullName: 'Bushra Jamil (Sample)',
    headline: 'Office assistant and receptionist',
    bio: 'Answers phones, files documents and handles walk-in clients. Speaks Urdu, Sindhi and English.',
    serviceId: 6,
    areaId: 37,
    hourlyRate: 450,
    isAvailable: false,
    isSample: true,
    serviceAreas: [{ areaId: 15, serviceId: 6 }],
    availability: weekdays('09:00', '17:00'),
  },
]

/** Fictional employers who "booked" the sample workers (used for sample reviews). */
export const SAMPLE_EMPLOYERS = [
  { id: '5a3e0000-0000-4000-8000-0000000000e1', email: 'sample.employer01@example.com', fullName: 'Sample Employer Ayesha' },
  { id: '5a3e0000-0000-4000-8000-0000000000e2', email: 'sample.employer02@example.com', fullName: 'Sample Employer Hamid' },
  { id: '5a3e0000-0000-4000-8000-0000000000e3', email: 'sample.employer03@example.com', fullName: 'Sample Employer Sana' },
]

/** Completed sample bookings, one per review below. */
export interface SampleBooking {
  id: string
  employerId: string
  workerId: string
  daysAgo: number
}

export const SAMPLE_BOOKINGS: SampleBooking[] = [
  { id: '5a3e0000-0000-4000-8000-00000000b001', employerId: SAMPLE_EMPLOYERS[0].id, workerId: SAMPLE_WORKERS[0].id, daysAgo: 40 },
  { id: '5a3e0000-0000-4000-8000-00000000b002', employerId: SAMPLE_EMPLOYERS[1].id, workerId: SAMPLE_WORKERS[0].id, daysAgo: 21 },
  { id: '5a3e0000-0000-4000-8000-00000000b003', employerId: SAMPLE_EMPLOYERS[0].id, workerId: SAMPLE_WORKERS[1].id, daysAgo: 30 },
  { id: '5a3e0000-0000-4000-8000-00000000b004', employerId: SAMPLE_EMPLOYERS[2].id, workerId: SAMPLE_WORKERS[1].id, daysAgo: 12 },
  { id: '5a3e0000-0000-4000-8000-00000000b005', employerId: SAMPLE_EMPLOYERS[1].id, workerId: SAMPLE_WORKERS[2].id, daysAgo: 25 },
  { id: '5a3e0000-0000-4000-8000-00000000b006', employerId: SAMPLE_EMPLOYERS[2].id, workerId: SAMPLE_WORKERS[3].id, daysAgo: 18 },
  { id: '5a3e0000-0000-4000-8000-00000000b007', employerId: SAMPLE_EMPLOYERS[0].id, workerId: SAMPLE_WORKERS[3].id, daysAgo: 9 },
  { id: '5a3e0000-0000-4000-8000-00000000b008', employerId: SAMPLE_EMPLOYERS[1].id, workerId: SAMPLE_WORKERS[4].id, daysAgo: 15 },
  { id: '5a3e0000-0000-4000-8000-00000000b009', employerId: SAMPLE_EMPLOYERS[2].id, workerId: SAMPLE_WORKERS[6].id, daysAgo: 7 },
  { id: '5a3e0000-0000-4000-8000-00000000b010', employerId: SAMPLE_EMPLOYERS[0].id, workerId: SAMPLE_WORKERS[8].id, daysAgo: 5 },
]

const ratings: Array<[number, string]> = [
  [5, 'Food was excellent and she kept the kitchen spotless.'],
  [4, 'Good cooking, arrived a little late on the first day.'],
  [5, 'Very safe driver and always on time for the school run.'],
  [4, 'Polite and knows the routes. Recommended.'],
  [5, 'Our daughter loved her. Very caring and responsible.'],
  [5, 'Fixed our AC quickly and explained the problem clearly.'],
  [4, 'Neat wiring work. Charged a fair price.'],
  [5, 'Thorough cleaning and very trustworthy.'],
  [4, 'Hard working and honest with stock counts.'],
  [5, 'The pulao for our dawat was a big hit with the guests.'],
]

export const SAMPLE_REVIEWS: Review[] = SAMPLE_BOOKINGS.map((b, i) => ({
  id: `5a3e0000-0000-4000-8000-00000000c0${String(i + 1).padStart(2, '0')}`,
  bookingId: b.id,
  reviewerId: b.employerId,
  revieweeId: b.workerId,
  reviewerName: SAMPLE_EMPLOYERS.find((e) => e.id === b.employerId)?.fullName ?? null,
  rating: ratings[i][0],
  comment: ratings[i][1],
  createdAt: new Date(Date.UTC(2026, 10, 30 - b.daysAgo)).toISOString(),
  isSample: true,
}))
