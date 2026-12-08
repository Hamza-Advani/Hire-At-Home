/**
 * Services offered on HireAtHome. Mirrors the `services` seed in
 * supabase/migrations/*_reference_data.sql (checked by a unit test).
 *
 * "Dukan/Office" is a default added for shop and office help; the owner
 * still needs to confirm the final list (see DEV_LOG.md).
 */
export interface Service {
  id: number
  name: string
  slug: string
  description: string
}

export const SERVICES: Service[] = [
  { id: 1, name: 'Ghar ka kaam', slug: 'ghar-ka-kaam', description: 'House cleaning, laundry and everyday chores' },
  { id: 2, name: 'Driver', slug: 'driver', description: 'Family, school-run and office drivers' },
  { id: 3, name: 'Repairs', slug: 'repairs', description: 'Electricians, plumbers and handymen' },
  { id: 4, name: 'Cook', slug: 'cook', description: 'Daily meals, desi cooking and event help' },
  { id: 5, name: 'Nanny', slug: 'nanny', description: 'Child care and babysitting' },
  { id: 6, name: 'Dukan/Office', slug: 'dukan-office', description: 'Shop helpers and office assistants' },
]
