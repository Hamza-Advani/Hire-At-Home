/**
 * Karachi zones and areas served by HireAtHome.
 *
 * This list is the single source of truth: the SQL seed in
 * supabase/migrations/*_reference_data.sql must contain exactly these names
 * (a unit test checks this). Coordinates are approximate neighbourhood
 * centres used only to place pins on the map.
 *
 * Zone placement and some spellings are unconfirmed; see DEV_LOG.md.
 */

export const ZONES = [
  'Karachi South',
  'Karachi East',
  'Karachi Central',
  'Karachi West',
  'Malir',
  'Korangi',
] as const

export type Zone = (typeof ZONES)[number]

export interface Area {
  id: number
  name: string
  zone: Zone
  lat: number
  lng: number
}

/** Names flagged for owner confirmation (spelling or location unclear). */
export const UNCONFIRMED_AREA_NAMES = [
  'Sulzia Bazaar',
  'Manakwara',
  'Pintura',
  'Shoba Bazaar',
  'Gulshan-e-Nepal',
  'Teen Kati Padi',
] as const

export const AREAS: Area[] = [
  // Karachi South
  { id: 1, name: 'Bolton Market', zone: 'Karachi South', lat: 24.8505, lng: 66.9985 },
  { id: 2, name: 'Jodia Bazaar', zone: 'Karachi South', lat: 24.8548, lng: 66.9962 },
  { id: 3, name: 'Shoba Bazaar', zone: 'Karachi South', lat: 24.8601, lng: 67.0049 },
  { id: 4, name: 'Defence', zone: 'Karachi South', lat: 24.8105, lng: 67.0652 },
  { id: 5, name: 'DHA', zone: 'Karachi South', lat: 24.7952, lng: 67.0598 },
  { id: 6, name: 'Clifton', zone: 'Karachi South', lat: 24.8138, lng: 67.0300 },
  { id: 7, name: 'Saddar', zone: 'Karachi South', lat: 24.8556, lng: 67.0200 },
  { id: 8, name: 'Lyari', zone: 'Karachi South', lat: 24.8652, lng: 66.9948 },
  { id: 9, name: 'Old City Area', zone: 'Karachi South', lat: 24.8580, lng: 67.0010 },
  { id: 10, name: 'Sulzia Bazaar', zone: 'Karachi South', lat: 24.8571, lng: 67.0031 },
  { id: 11, name: 'Manakwara', zone: 'Karachi South', lat: 24.8612, lng: 66.9991 },
  { id: 12, name: 'Pintura', zone: 'Karachi South', lat: 24.8562, lng: 67.0079 },
  { id: 13, name: 'Teen Kati Padi', zone: 'Karachi South', lat: 24.8593, lng: 67.0041 },
  // Karachi East
  { id: 14, name: 'Gulshan-e-Iqbal', zone: 'Karachi East', lat: 24.9204, lng: 67.0952 },
  { id: 15, name: 'Gulistan-e-Johar', zone: 'Karachi East', lat: 24.9152, lng: 67.1301 },
  { id: 16, name: 'PECHS', zone: 'Karachi East', lat: 24.8702, lng: 67.0651 },
  { id: 17, name: 'Tariq Road', zone: 'Karachi East', lat: 24.8721, lng: 67.0598 },
  { id: 18, name: 'Bahadurabad', zone: 'Karachi East', lat: 24.8803, lng: 67.0702 },
  { id: 19, name: 'Gulshan-e-Nepal', zone: 'Karachi East', lat: 24.9251, lng: 67.1049 },
  // Karachi Central
  { id: 20, name: 'Naazimabad', zone: 'Karachi Central', lat: 24.9101, lng: 67.0301 },
  { id: 21, name: 'New Naazimabad', zone: 'Karachi Central', lat: 24.9452, lng: 67.0198 },
  { id: 22, name: 'Nazimabad', zone: 'Karachi Central', lat: 24.9122, lng: 67.0322 },
  { id: 23, name: 'North Nazimabad', zone: 'Karachi Central', lat: 24.9401, lng: 67.0402 },
  { id: 24, name: 'Gulberg', zone: 'Karachi Central', lat: 24.9302, lng: 67.0701 },
  { id: 25, name: 'Liaquatabad', zone: 'Karachi Central', lat: 24.9051, lng: 67.0452 },
  { id: 26, name: 'Azizabad', zone: 'Karachi Central', lat: 24.9202, lng: 67.0651 },
  { id: 27, name: 'Federal B Area', zone: 'Karachi Central', lat: 24.9302, lng: 67.0802 },
  { id: 28, name: 'Teen Hatti', zone: 'Karachi Central', lat: 24.8902, lng: 67.0421 },
  { id: 29, name: 'Nagan', zone: 'Karachi Central', lat: 24.9651, lng: 67.0652 },
  // Karachi West
  { id: 30, name: 'Northern Bypass', zone: 'Karachi West', lat: 24.9702, lng: 66.9801 },
  { id: 31, name: 'Orangi Town', zone: 'Karachi West', lat: 24.9502, lng: 66.9902 },
  { id: 32, name: 'Surjani Town', zone: 'Karachi West', lat: 25.0302, lng: 67.0601 },
  { id: 33, name: 'Keamari', zone: 'Karachi West', lat: 24.8402, lng: 66.9751 },
  { id: 34, name: 'Kemari', zone: 'Karachi West', lat: 24.8302, lng: 66.9801 },
  // Malir
  { id: 35, name: 'Malir', zone: 'Malir', lat: 24.8952, lng: 67.2001 },
  { id: 36, name: 'Model Colony', zone: 'Malir', lat: 24.8852, lng: 67.1851 },
  { id: 37, name: 'Scheme 33', zone: 'Malir', lat: 24.9452, lng: 67.1401 },
  // Korangi
  { id: 38, name: 'Korangi', zone: 'Korangi', lat: 24.8302, lng: 67.1301 },
  { id: 39, name: 'Landhi', zone: 'Korangi', lat: 24.8502, lng: 67.2001 },
  { id: 40, name: 'Shah Faisal Colony', zone: 'Korangi', lat: 24.8752, lng: 67.1501 },
]

/** Karachi city centre, used as the default map view. */
export const KARACHI_CENTER: [number, number] = [24.8907, 67.0798]
