import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { BookingCard } from '../components/dashboard/BookingCard'
import { ProfileSettings } from '../components/dashboard/ProfileSettings'
import { WorkerSettings } from '../components/dashboard/WorkerSettings'
import { Alert, EmptyState, Loading, SampleBadge } from '../components/Status'
import {
  getMyWorkerProfile,
  listFavouriteIds,
  listHiringHistory,
  listMyBookings,
  listMyReviewedBookingIds,
  setFavourite,
} from '../lib/account'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { formatRating } from '../lib/rating'
import { usePageMeta } from '../lib/seo'
import type { Booking, Profile } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { useReferenceData } from '../lib/useReferenceData'

function useBookings(userId: string) {
  return useAsync(async () => {
    const [bookings, reviewed] = await Promise.all([listMyBookings(), listMyReviewedBookingIds(userId)])
    return { bookings, reviewed }
  }, [userId])
}

function BookingList({ title, bookings, viewer, reviewed, onChanged, empty }: {
  title: string
  bookings: Booking[]
  viewer: 'employer' | 'worker'
  reviewed: Set<string>
  onChanged: () => void
  empty: string
}) {
  const { areas, services } = useReferenceData()
  return (
    <section className="stack" aria-label={title}>
      <h2>{title}</h2>
      {bookings.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <ul className="plain-list stack">
          {bookings.map((b) => (
            <li key={b.id}>
              <BookingCard booking={b} viewer={viewer} areas={areas} services={services} reviewed={reviewed.has(b.id)} onChanged={onChanged} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const ACTIVE = new Set(['requested', 'accepted'])

/** Row of headline numbers at the top of a dashboard (Design Guide, sections 10 and 11). */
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

function Account() {
  return (
    <div id="account" tabIndex={-1}>
      <ProfileSettings />
    </div>
  )
}

function EmployerDashboard({ profile }: { profile: Profile }) {
  const bookings = useBookings(profile.id)
  const history = useAsync(
    async () => {
      const [workers, favourites] = await Promise.all([listHiringHistory(profile.id), listFavouriteIds()])
      return { workers, favourites }
    },
    [profile.id],
  )
  const [favs, setFavs] = useState<Set<string> | null>(null)
  const [favError, setFavError] = useState<string | null>(null)
  const favourites = favs ?? history.data?.favourites ?? new Set<string>()

  async function toggleFav(workerId: string) {
    const on = !favourites.has(workerId)
    const next = new Set(favourites)
    if (on) next.add(workerId)
    else next.delete(workerId)
    setFavs(next)
    setFavError(null)
    try {
      await setFavourite(profile.id, workerId, on)
    } catch (err) {
      setFavs(favourites)
      setFavError(friendlyError(err))
    }
  }

  const all = bookings.data?.bookings ?? []
  const pastWorkers = [...(history.data?.workers ?? [])].sort(
    (a, b) => Number(favourites.has(b.workerId)) - Number(favourites.has(a.workerId)),
  )

  const toReview = all.filter((b) => b.status === 'completed' && !bookings.data?.reviewed.has(b.id)).length

  return (
    <>
    {bookings.data && (
      <StatTiles
        items={[
          { label: 'Active bookings', value: all.filter((b) => ACTIVE.has(b.status)).length },
          { label: 'Completed', value: all.filter((b) => b.status === 'completed').length },
          { label: 'Workers hired', value: history.data?.workers.length ?? 0 },
          { label: 'Reviews to write', value: toReview },
        ]}
      />
    )}
    <div className="dashboard-layout">
      <div className="stack">
        {bookings.loading ? (
          <Loading label="Loading bookings…" />
        ) : bookings.error ? (
          <Alert kind="error">{bookings.error}</Alert>
        ) : (
          <>
            <BookingList
              title="Current bookings"
              bookings={all.filter((b) => ACTIVE.has(b.status))}
              viewer="employer"
              reviewed={bookings.data!.reviewed}
              onChanged={bookings.reload}
              empty="No current bookings. Find a worker to get started."
            />
            <BookingList
              title="Past bookings"
              bookings={all.filter((b) => !ACTIVE.has(b.status))}
              viewer="employer"
              reviewed={bookings.data!.reviewed}
              onChanged={() => {
                bookings.reload()
                history.reload()
              }}
              empty="No past bookings yet."
            />
          </>
        )}
      </div>

      <aside className="stack">
        <section className="card panel-sand" aria-labelledby="rehire-heading">
          <h2 id="rehire-heading">Hire again</h2>
          {favError && <Alert kind="error">{favError}</Alert>}
          {history.loading ? (
            <Loading />
          ) : history.error ? (
            <Alert kind="error">{history.error}</Alert>
          ) : pastWorkers.length === 0 ? (
            <p className="muted">Workers you have booked will appear here for one-tap rebooking.</p>
          ) : (
            <ul className="plain-list stack">
              {pastWorkers.map((w) => (
                <li key={w.workerId} className="rehire-item">
                  <p>
                    <Link to={`/workers/${w.workerId}`}>
                      <strong>{w.workerName ?? 'Worker'}</strong>
                    </Link>{' '}
                    {w.isSample && <SampleBadge />}
                    <br />
                    <span className="small muted">
                      {w.serviceName ?? 'Service'} · {w.areaName ?? 'Karachi'} · {formatRating(w.ratingAvg)}★ · hired{' '}
                      {w.completedBookings} time{w.completedBookings === 1 ? '' : 's'}
                    </span>
                  </p>
                  <div className="btn-row">
                    <Link className="btn btn-small" to={`/book/${w.workerId}`} aria-disabled={!w.isAvailable}>
                      Rebook
                    </Link>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary fav-button"
                      aria-pressed={favourites.has(w.workerId)}
                      onClick={() => toggleFav(w.workerId)}
                    >
                      {favourites.has(w.workerId) ? '★ Favourite' : '☆ Add to favourites'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p>
            <Link to="/search">Find new workers</Link>
          </p>
        </section>
        <Account />
      </aside>
    </div>
    </>
  )
}

function WorkerDashboard({ profile }: { profile: Profile }) {
  const bookings = useBookings(profile.id)
  const me = useAsync(() => getMyWorkerProfile(profile.id), [profile.id])
  const { areas, services } = useReferenceData()
  const all = bookings.data?.bookings ?? []
  const requests = all.filter((b) => b.status === 'requested')

  return (
    <>
    {bookings.data && (
      <StatTiles
        items={[
          { label: 'Active jobs', value: all.filter((b) => b.status === 'accepted').length },
          { label: 'New requests', value: requests.length },
          { label: 'Completed jobs', value: all.filter((b) => b.status === 'completed').length },
          { label: 'Available now', value: me.data?.isAvailable ? 'Yes' : 'No' },
        ]}
      />
    )}
    <div className="dashboard-layout">
      <div className="stack">
        {me.data && !me.data.headline && (
          <Alert kind="warning">Complete your worker profile below so employers can find you in search.</Alert>
        )}
        {bookings.loading ? (
          <Loading label="Loading bookings…" />
        ) : bookings.error ? (
          <Alert kind="error">{bookings.error}</Alert>
        ) : (
          <>
            <BookingList
              title={`New requests (${requests.length})`}
              bookings={requests}
              viewer="worker"
              reviewed={bookings.data!.reviewed}
              onChanged={bookings.reload}
              empty="No new requests right now."
            />
            <BookingList
              title="Upcoming and past jobs"
              bookings={all.filter((b) => b.status !== 'requested')}
              viewer="worker"
              reviewed={bookings.data!.reviewed}
              onChanged={bookings.reload}
              empty="Accepted and completed jobs will appear here."
            />
          </>
        )}
        {me.loading ? (
          <Loading label="Loading your profile…" />
        ) : me.error ? (
          <Alert kind="error">{me.error}</Alert>
        ) : me.data ? (
          <WorkerSettings userId={profile.id} initial={me.data} areas={areas} services={services} onSaved={me.reload} />
        ) : (
          <Alert kind="error">Your worker profile is missing. Please contact support.</Alert>
        )}
      </div>
      <aside className="stack">
        <Account />
        <p>
          <Link to={`/workers/${profile.id}`}>View your public profile</Link>
        </p>
      </aside>
    </div>
    </>
  )
}

export default function DashboardPage() {
  usePageMeta({
    title: 'Your dashboard',
    description: 'Manage your HireAtHome bookings, reviews and profile.',
    path: '/dashboard',
    noIndex: true,
  })
  const { profile } = useAuth()
  const location = useLocation()
  const flash = (location.state as { flash?: string } | null)?.flash

  if (!profile) return <div className="page container"><Loading /></div>

  return (
    <div className="page container">
      <h1>
        {profile.fullName ? `Assalam o Alaikum, ${profile.fullName.split(' ')[0]}` : 'Your dashboard'}
      </h1>
      <p className="muted">
        {profile.role === 'employer' && 'Employer account'}
        {profile.role === 'worker' && 'Worker account'}
        {profile.role === 'admin' && 'Administrator account'}
      </p>
      {flash && <Alert kind="success">{flash}</Alert>}
      {profile.role === 'employer' && <EmployerDashboard profile={profile} />}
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
