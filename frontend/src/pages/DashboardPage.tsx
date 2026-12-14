import { CalendarDays, Heart, LayoutGrid, ListChecks, Lock, Search, Star, User } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { BookingCard } from '../components/dashboard/BookingCard'
import { ProfileSettings } from '../components/dashboard/ProfileSettings'
import { WorkerSettings } from '../components/dashboard/WorkerSettings'
import { Alert, EmptyState, Loading, SampleBadge } from '../components/Status'
import { Avatar, StatusChip, Stars } from '../components/ui'
import {
  getHouseholdRating,
  getMyWorkerProfile,
  listHiringHistory,
  listMyBookings,
  listMyReviewedBookingIds,
} from '../lib/account'
import { getWorker, listWorkers } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatTime, groupByDay } from '../lib/availability'
import { MASKED_PHONE } from '../lib/calendar'
import { formatWhen, shortName } from '../lib/display'
import { formatRating } from '../lib/rating'
import { usePageMeta } from '../lib/seo'
import type { Booking, Profile } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useFavourites } from '../lib/useFavourites'
import { useReferenceData } from '../lib/useReferenceData'

function useBookings(userId: string) {
  return useAsync(async () => {
    const [bookings, reviewed] = await Promise.all([listMyBookings(), listMyReviewedBookingIds(userId)])
    return { bookings, reviewed }
  }, [userId])
}

const ACTIVE = new Set(['requested', 'accepted'])

/** Four summary cards at the top of a dashboard (prototype screens 06 and 07). */
function StatTiles({ items }: { items: Array<{ label: string; value: string | number }> }) {
  return (
    <ul className="stat-grid plain-list" data-testid="dashboard-stats">
      {items.map((t) => (
        <li key={t.label} className="stat-tile">
          <span className="stat-value">{t.value}</span>
          <span className="stat-label">{t.label}</span>
        </li>
      ))}
    </ul>
  )
}

/** Desktop sidebar; phones use the bottom tab bar instead. */
function Sidebar({ items }: { items: Array<{ href: string; label: string; icon: ReactNode; badge?: number }> }) {
  return (
    <nav className="dash-sidebar" aria-label="Dashboard">
      <ul>
        {items.map((i) => (
          <li key={i.href}>
            {i.href.startsWith('#') ? (
              <a href={i.href}>
                {i.icon}
                {i.label}
              </a>
            ) : (
              <Link to={i.href}>
                {i.icon}
                {i.label}
              </Link>
            )}
            {i.badge ? <span className="count-badge">{i.badge}</span> : null}
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Account() {
  return (
    <section id="account" tabIndex={-1} aria-label="Account">
      <ProfileSettings />
    </section>
  )
}

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
] as const
type TabKey = (typeof TABS)[number]['key']

/** Household bookings as a table with tabs; "Details" opens the full card below the row. */
function BookingsTable({
  bookings,
  reviewed,
  onChanged,
}: {
  bookings: Booking[]
  reviewed: Set<string>
  onChanged: () => void
}) {
  const { areas, services } = useReferenceData()
  const [tab, setTab] = useState<TabKey>('all')
  const [open, setOpen] = useState<{ id: string; review: boolean } | null>(null)
  const shown = bookings.filter((b) =>
    tab === 'all' ? true : tab === 'upcoming' ? ACTIVE.has(b.status) : !ACTIVE.has(b.status),
  )

  return (
    <section id="bookings" className="card panel-pad" aria-labelledby="bookings-heading">
      <div className="section-row">
        <h2 id="bookings-heading">Bookings</h2>
        <div role="tablist" aria-label="Show bookings" className="tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key)
                setOpen(null)
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <EmptyState title={tab === 'past' ? 'No past bookings yet.' : 'No bookings here yet.'}>
          <p>
            <Link to="/search">Find a worker</Link> to send your first request.
          </p>
        </EmptyState>
      ) : (
        <table className="bookings-table" data-testid="bookings-table">
          <thead>
            <tr>
              <th scope="col">Worker</th>
              <th scope="col">When</th>
              <th scope="col">Status</th>
              <th scope="col">Contact</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.flatMap((b) => {
              const service = services.find((s) => s.id === b.serviceId)
              const isOpen = open?.id === b.id
              const canReview = b.status === 'completed' && !reviewed.has(b.id)
              const rows = [
                <tr key={b.id} data-testid="booking-row">
                  <td data-label="Worker">
                    <strong>{b.workerName ?? 'Worker'}</strong> {b.isSample && <SampleBadge />}
                    <br />
                    <span className="small muted">{service?.name ?? 'Service'}</span>
                  </td>
                  <td data-label="When">{formatWhen(b.scheduledFor)}</td>
                  <td data-label="Status">
                    <StatusChip status={b.status === 'completed' && reviewed.has(b.id) ? 'reviewed' : b.status} />
                  </td>
                  <td data-label="Contact">
                    {b.status === 'accepted' ? (
                      <span className="small">Unlocked: open Details</span>
                    ) : (
                      <span className="mono muted" role="img" aria-label="Phone number hidden">
                        {MASKED_PHONE}
                      </span>
                    )}
                  </td>
                  <td data-label="Actions">
                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn btn-small btn-secondary"
                        aria-expanded={isOpen}
                        aria-controls={`details-${b.id}`}
                        onClick={() => setOpen(isOpen ? null : { id: b.id, review: false })}
                      >
                        Details
                      </button>
                      {canReview && (
                        <button type="button" className="btn btn-small" onClick={() => setOpen({ id: b.id, review: true })}>
                          Review
                        </button>
                      )}
                      {!ACTIVE.has(b.status) && (
                        <Link className="btn btn-small btn-secondary" to={`/book/${b.workerId}`}>
                          Rebook
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>,
              ]
              if (isOpen)
                rows.push(
                  <tr key={`${b.id}-details`} className="details-row">
                    <td colSpan={5} id={`details-${b.id}`}>
                      <BookingCard
                        key={`${b.id}-${open.review}`}
                        booking={b}
                        viewer="employer"
                        areas={areas}
                        services={services}
                        reviewed={reviewed.has(b.id)}
                        startReviewing={open.review}
                        onChanged={onChanged}
                      />
                    </td>
                  </tr>,
                )
              return rows
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** Which bookings show a phone number (prototype: contact visibility legend). */
function ContactLegend() {
  return (
    <section className="card panel-pad" aria-labelledby="legend-heading">
      <h2 id="legend-heading" className="panel-title">
        <Lock size={16} aria-hidden="true" /> Contact visibility
      </h2>
      <ul className="legend-list">
        <li>
          <StatusChip status="requested" /> Hidden on both sides
        </li>
        <li>
          <StatusChip status="accepted" /> You see the worker&apos;s number; they see yours
        </li>
        <li>
          <StatusChip status="completed" /> Hidden again
        </li>
        <li>
          <StatusChip status="declined" /> Never shared
        </li>
      </ul>
    </section>
  )
}

function HouseholdDashboard({ profile }: { profile: Profile }) {
  const bookings = useBookings(profile.id)
  const favourites = useFavourites()
  const workers = useAsync(listWorkers, [])
  const history = useAsync(() => listHiringHistory(profile.id), [profile.id])
  const myRating = useAsync(() => getHouseholdRating(profile.id), [profile.id])
  const { services } = useReferenceData()

  const all = bookings.data?.bookings ?? []
  const saved = (workers.data ?? []).filter((w) => favourites.has(w.id))

  return (
    <div className="dash-layout">
      <Sidebar
        items={[
          { href: '#overview', label: 'Overview', icon: <LayoutGrid size={16} aria-hidden="true" /> },
          { href: '#bookings', label: 'My bookings', icon: <CalendarDays size={16} aria-hidden="true" /> },
          { href: '#favourites', label: 'Favourites', icon: <Heart size={16} aria-hidden="true" /> },
          { href: '#account', label: 'Account', icon: <User size={16} aria-hidden="true" /> },
          { href: '/search', label: 'Find workers', icon: <Search size={16} aria-hidden="true" /> },
        ]}
      />
      <div className="stack dash-main">
        <div id="overview">
          {bookings.data && (
            <StatTiles
              items={[
                { label: 'Pending', value: all.filter((b) => b.status === 'requested').length },
                { label: 'Accepted', value: all.filter((b) => b.status === 'accepted').length },
                { label: 'Completed', value: all.filter((b) => b.status === 'completed').length },
                { label: 'Favourites', value: saved.length },
              ]}
            />
          )}
          {myRating.data && myRating.data.count > 0 && (
            <p className="small muted" data-testid="my-household-rating">
              Workers rate your household {myRating.data.avg.toFixed(1)}★ ({myRating.data.count} review
              {myRating.data.count === 1 ? '' : 's'}).
            </p>
          )}
        </div>

        {bookings.loading ? (
          <Loading label="Loading bookings…" />
        ) : bookings.error ? (
          <Alert kind="error">{bookings.error}</Alert>
        ) : (
          <BookingsTable bookings={all} reviewed={bookings.data!.reviewed} onChanged={bookings.reload} />
        )}

        <section id="favourites" className="card panel-pad" aria-labelledby="fav-heading">
          <div className="section-row">
            <h2 id="fav-heading">Favourites</h2>
            <Link to="/search">Find more →</Link>
          </div>
          {favourites.error && <Alert kind="error">{favourites.error}</Alert>}
          {saved.length === 0 ? (
            <p className="muted">Tap the heart on a worker to save them here for quick rebooking.</p>
          ) : (
            <ul className="fav-row" data-testid="favourites">
              {saved.map((w) => (
                <li key={w.id} className="card fav-card">
                  <Avatar name={w.fullName} />
                  <span>
                    <Link to={`/workers/${w.slug || w.id}`}>
                      <strong>{shortName(w.fullName)}</strong>
                    </Link>
                    <br />
                    <span className="small muted">
                      {services.find((s) => s.id === w.serviceId)?.name ?? 'Worker'} ·{' '}
                      {w.ratingCount ? `${formatRating(w.ratingAvg)}★` : 'New'}
                    </span>
                  </span>
                  <Link className="btn btn-small" to={`/book/${w.id}`}>
                    Book
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(history.data ?? []).length > 0 && (
            <>
              <h3 className="eyebrow gap-top">Hired before</h3>
              <ul className="plain-list stack-sm">
                {history.data!.map((w) => (
                  <li key={w.workerId} className="rehire-item">
                    <span>
                      <strong>{w.workerName ?? 'Worker'}</strong> {w.isSample && <SampleBadge />}
                      <span className="small muted">
                        {' '}
                        · {w.serviceName ?? 'Service'} · hired {w.completedBookings} time
                        {w.completedBookings === 1 ? '' : 's'}
                      </span>
                    </span>
                    <span className="btn-row">
                      <Link className="btn btn-small" to={`/book/${w.workerId}`}>
                        Rebook
                      </Link>
                      <button
                        type="button"
                        className="btn btn-small btn-secondary"
                        aria-pressed={favourites.has(w.workerId)}
                        onClick={() => void favourites.toggle(w.workerId)}
                      >
                        <Heart size={14} fill={favourites.has(w.workerId) ? 'currentColor' : 'none'} aria-hidden="true" />
                        {favourites.has(w.workerId) ? 'Saved' : 'Save'}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <ContactLegend />
        <Account />
      </div>
    </div>
  )
}

function WorkerDashboard({ profile }: { profile: Profile }) {
  const bookings = useBookings(profile.id)
  const me = useAsync(() => getMyWorkerProfile(profile.id), [profile.id])
  // Same public numbers households see on the profile (confirmed employers).
  const publicMe = useAsync(() => (me.data?.slug ? getWorker(me.data.slug) : Promise.resolve(null)), [me.data?.slug])
  const { areas, services } = useReferenceData()
  const all = useMemo(() => bookings.data?.bookings ?? [], [bookings.data])
  const requests = all.filter((b) => b.status === 'requested')
  const [now] = useState(() => Date.now())
  const nextJob = all
    .filter((b) => b.status === 'accepted' && Date.parse(b.scheduledFor ?? '') >= now)
    .sort((a, b) => Date.parse(a.scheduledFor!) - Date.parse(b.scheduledFor!))[0]
  const week = groupByDay(me.data?.availability ?? [])
  const jobs = all.filter((b) => b.status !== 'requested')

  return (
    <div className="dash-layout">
      <Sidebar
        items={[
          {
            href: '#requests',
            label: 'Requests',
            icon: <ListChecks size={16} aria-hidden="true" />,
            badge: requests.length,
          },
          { href: '#schedule', label: 'Schedule', icon: <CalendarDays size={16} aria-hidden="true" /> },
          { href: '#profile', label: 'My profile', icon: <Star size={16} aria-hidden="true" /> },
          { href: '#account', label: 'Account', icon: <User size={16} aria-hidden="true" /> },
        ]}
      />
      <div className="stack dash-main">
        {bookings.data && (
          <StatTiles
            items={[
              { label: 'New requests', value: requests.length },
              { label: 'Rating', value: me.data?.ratingCount ? `${me.data.ratingAvg.toFixed(1)}★` : 'New' },
              { label: 'Jobs done', value: all.filter((b) => b.status === 'completed').length },
              { label: 'Employers confirmed', value: publicMe.data?.employersConfirmed ?? 0 },
            ]}
          />
        )}
        {me.data && !me.data.headline && (
          <Alert kind="warning">Complete your worker profile below so households can find you in search.</Alert>
        )}

        {nextJob && (
          <section className="card panel-pad next-job" aria-labelledby="next-heading" data-testid="next-job">
            <p className="eyebrow">Next job</p>
            <h2 id="next-heading" className="panel-title">
              {formatWhen(nextJob.scheduledFor)} · {nextJob.durationHours} hours
            </h2>
            <p>
              {nextJob.employerName ?? 'Household'} · {services.find((s) => s.id === nextJob.serviceId)?.name ?? 'Service'}{' '}
              · {areas.find((a) => a.id === nextJob.areaId)?.name ?? 'Karachi'}
            </p>
            <p className="small muted">The household can see your number and will contact you with the address.</p>
          </section>
        )}

        <section id="requests" className="stack" aria-labelledby="requests-heading">
          <div className="section-row">
            <h2 id="requests-heading">Requests</h2>
            {requests.length > 0 && <span className="chip chip-pending">{requests.length} new</span>}
          </div>
          {bookings.loading ? (
            <Loading label="Loading requests…" />
          ) : bookings.error ? (
            <Alert kind="error">{bookings.error}</Alert>
          ) : requests.length === 0 ? (
            <EmptyState title="No new requests right now." />
          ) : (
            <ul className="plain-list stack">
              {requests.map((b) => (
                <li key={b.id}>
                  <BookingCard
                    booking={b}
                    viewer="worker"
                    areas={areas}
                    services={services}
                    reviewed={bookings.data!.reviewed.has(b.id)}
                    onChanged={bookings.reload}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="schedule" className="card panel-pad" aria-labelledby="week-heading">
          <div className="section-head">
            <h2 id="week-heading" className="panel-title">
              This week
            </h2>
            <a href="#profile">Edit availability</a>
          </div>
          <ul className="week-grid" data-testid="week-grid">
            {week.map((d) => (
              <li key={d.day} className={d.windows.length ? 'on' : 'off'}>
                <strong>{d.name.slice(0, 3)}</strong>
                <span className="small">
                  {d.windows.length
                    ? d.windows.map((w) => `${formatTime(w.startTime)}–${formatTime(w.endTime)}`).join(', ')
                    : 'Off'}
                </span>
              </li>
            ))}
          </ul>
          <p className="small muted gap-top">Change your hours in My profile below.</p>
        </section>

        {bookings.data && (
          <section className="stack" aria-labelledby="jobs-heading">
            <h2 id="jobs-heading">Upcoming and past jobs</h2>
            {jobs.length === 0 ? (
              <EmptyState title="Accepted and completed jobs will appear here." />
            ) : (
              <ul className="plain-list stack">
                {jobs.map((b) => (
                  <li key={b.id}>
                    <BookingCard
                      booking={b}
                      viewer="worker"
                      areas={areas}
                      services={services}
                      reviewed={bookings.data!.reviewed.has(b.id)}
                      onChanged={bookings.reload}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section id="profile" aria-label="My profile" className="stack">
          {me.loading ? (
            <Loading label="Loading your profile…" />
          ) : me.error ? (
            <Alert kind="error">{me.error}</Alert>
          ) : me.data ? (
            <>
              <WorkerSettings userId={profile.id} initial={me.data} areas={areas} services={services} onSaved={me.reload} />
              <p>
                <Link to={`/workers/${me.data.slug || profile.id}`}>View your public profile</Link>
                {me.data.ratingCount > 0 && (
                  <>
                    {' '}
                    · <Stars value={me.data.ratingAvg} /> {me.data.ratingCount} reviews
                  </>
                )}
              </p>
            </>
          ) : (
            <Alert kind="error">Your worker profile is missing. Please contact support.</Alert>
          )}
        </section>
        <Account />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { profile } = useAuth()
  const isWorker = profile?.role === 'worker'
  usePageMeta({
    title: isWorker ? 'Your requests' : 'Your bookings',
    description: 'Manage your HireAtHome bookings, reviews and profile.',
    path: isWorker ? '/worker/requests' : '/dashboard',
    noIndex: true,
  })
  const location = useLocation()
  const flash = (location.state as { flash?: string } | null)?.flash

  if (!profile)
    return (
      <div className="page container">
        <Loading />
      </div>
    )

  return (
    <div className="page container">
      <h1>{profile.fullName ? `Welcome back, ${profile.fullName.split(' ')[0]}` : 'Your dashboard'}</h1>
      <p className="muted">
        {profile.role === 'employer' && 'Track every request in one place.'}
        {profile.role === 'worker' && 'Worker account'}
        {profile.role === 'admin' && 'Administrator account'}
      </p>
      {profile.role === 'employer' && (
        <p>
          <Link className="btn" to="/search">
            Find a worker
          </Link>
        </p>
      )}
      {flash && <Alert kind="success">{flash}</Alert>}
      {profile.role === 'employer' && <HouseholdDashboard profile={profile} />}
      {profile.role === 'worker' && <WorkerDashboard profile={profile} />}
      {profile.role === 'admin' && (
        <div className="stack">
          <p>
            <Link className="btn" to="/admin">
              Open the admin panel
            </Link>
          </p>
          <Account />
        </div>
      )}
    </div>
  )
}
