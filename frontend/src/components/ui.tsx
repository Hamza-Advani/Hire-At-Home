/**
 * Small presentational pieces from the prototype: icons, avatar, stars,
 * status chips and trust badges. No data fetching here.
 */
import {
  Baby,
  BadgeCheck,
  Brush,
  Car,
  CookingPot,
  Droplet,
  Hammer,
  HeartHandshake,
  Leaf,
  type LucideIcon,
  PaintRoller,
  ShieldCheck,
  Shirt,
  Snowflake,
  Sparkles,
  Star,
  Wrench,
  Zap,
} from 'lucide-react'
import { type DisplayStatus, initials, STATUS_TEXT } from '../lib/display'

/** icon_key (services table) -> icon. Unknown keys fall back to a wrench. */
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  broom: Brush,
  car: Car,
  pot: CookingPot,
  baby: Baby,
  wrench: Wrench,
  sparkles: Sparkles,
  leaf: Leaf,
  shirt: Shirt,
  heart: HeartHandshake,
  bolt: Zap,
  droplet: Droplet,
  hammer: Hammer,
  brush: PaintRoller,
  snowflake: Snowflake,
}

export function CategoryIcon({ iconKey, size = 20 }: { iconKey?: string; size?: number }) {
  const Icon = (iconKey && CATEGORY_ICONS[iconKey]) || Wrench
  return <Icon size={size} aria-hidden="true" />
}

/** Stable colour for a name, so the same person always gets the same avatar. */
function colourIndex(seed: string): number {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h % 6
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`avatar avatar-${colourIndex(name)}${size === 'md' ? '' : ` avatar-${size}`}`} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

/** Five stars, filled to the nearest whole star, with an accessible label. */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const full = Math.round(value)
  return (
    <span className="stars" role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} className={n <= full ? undefined : 'off'} fill="currentColor" aria-hidden="true" />
      ))}
    </span>
  )
}

const STATUS_CLASS: Record<DisplayStatus, string> = {
  requested: 'chip-pending',
  accepted: 'chip-accepted',
  completed: 'chip-completed',
  declined: 'chip-declined',
  cancelled: 'chip-cancelled',
  reviewed: 'chip-reviewed',
}

export function StatusChip({ status }: { status: DisplayStatus }) {
  return (
    <span className={`chip ${STATUS_CLASS[status]}`} data-testid="status-chip">
      {STATUS_TEXT[status]}
    </span>
  )
}

/**
 * Trust badges. Only facts the system checked: an admin verified the phone,
 * and households with completed bookings. Never an ID claim.
 */
export function TrustBadges({
  phoneVerified,
  employersConfirmed,
  compact = false,
}: {
  phoneVerified: boolean
  employersConfirmed: number
  compact?: boolean
}) {
  if (!phoneVerified && employersConfirmed === 0) return null
  return (
    <span className="badge-row">
      {phoneVerified && (
        <span className="badge-trust badge-phone">
          <BadgeCheck size={12} aria-hidden="true" /> {compact ? 'Verified' : 'Phone verified'}
        </span>
      )}
      {employersConfirmed > 0 && (
        <span className="badge-trust badge-employer">
          <ShieldCheck size={12} aria-hidden="true" />{' '}
          {compact
            ? 'Employer ✓'
            : employersConfirmed === 1
              ? 'Employer confirmed'
              : `${employersConfirmed} past employers confirmed`}
        </span>
      )}
    </span>
  )
}
