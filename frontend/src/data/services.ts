/**
 * Categories offered on HireAtHome (stored in the `services` table).
 * Mirrors supabase/migrations/20261214000100_prototype_data_model.sql,
 * checked by backend/tests/referenceData.test.ts.
 *
 * Earlier names (DEV_LOG decision 27): Ghar ka kaam -> Maid, Repairs ->
 * Skilled, Dukan/Office -> Cleaner. Same ids, so old links keep working.
 */
export interface Service {
  id: number
  name: string
  slug: string
  description: string
  iconKey: string
  sortOrder: number
}

export const SERVICES: Service[] = [
  { id: 1, name: 'Maid', slug: 'maid', description: 'House cleaning, laundry and everyday chores', iconKey: 'broom', sortOrder: 1 },
  { id: 2, name: 'Driver', slug: 'driver', description: 'Family, school-run and office drivers', iconKey: 'car', sortOrder: 2 },
  { id: 4, name: 'Cook', slug: 'cook', description: 'Daily meals, desi cooking and event help', iconKey: 'pot', sortOrder: 3 },
  { id: 5, name: 'Nanny', slug: 'nanny', description: 'Child care and babysitting', iconKey: 'baby', sortOrder: 4 },
  { id: 3, name: 'Skilled', slug: 'skilled', description: 'Handymen and general repair work', iconKey: 'wrench', sortOrder: 5 },
  { id: 6, name: 'Cleaner', slug: 'cleaner', description: 'Deep cleaning for homes, shops and offices', iconKey: 'sparkles', sortOrder: 6 },
  { id: 7, name: 'Gardener', slug: 'gardener', description: 'Lawns, plants and rooftop gardens', iconKey: 'leaf', sortOrder: 7 },
  { id: 8, name: 'Laundry', slug: 'laundry', description: 'Washing, ironing and folding', iconKey: 'shirt', sortOrder: 8 },
  { id: 9, name: 'Elder care', slug: 'elder-care', description: 'Companionship and daily help for elders', iconKey: 'heart', sortOrder: 9 },
  { id: 10, name: 'Electrician', slug: 'electrician', description: 'Wiring, UPS, fans and fittings', iconKey: 'bolt', sortOrder: 10 },
  { id: 11, name: 'Plumber', slug: 'plumber', description: 'Leaks, taps, tanks and motors', iconKey: 'droplet', sortOrder: 11 },
  { id: 12, name: 'Carpenter', slug: 'carpenter', description: 'Furniture repair, doors and fittings', iconKey: 'hammer', sortOrder: 12 },
  { id: 13, name: 'Painter', slug: 'painter', description: 'Interior and exterior painting', iconKey: 'brush', sortOrder: 13 },
  { id: 14, name: 'AC technician', slug: 'ac-technician', description: 'Split AC servicing, gas refill and repair', iconKey: 'snowflake', sortOrder: 14 },
]
