import { Link } from 'react-router'
import { adminGetStats, adminListAuditLog, adminSampleStats, describeAction, type AdminStats } from '../../lib/admin'
import { useAsync } from '../../lib/useAsync'
import { ErrorPanel, fmtDateTime, SkeletonRows } from './shared'

/** Line chart of bookings per day. Teal only, with the numbers in a table for screen readers. */
function BookingsChart({ days }: { days: AdminStats['bookingsPerDay'] }) {
  const w = 560
  const h = 200
  const pad = 28
  const max = Math.max(1, ...days.map((d) => d.count))
  const x = (i: number) => pad + (i * (w - pad * 2)) / Math.max(1, days.length - 1)
  const y = (n: number) => h - pad - (n * (h - pad * 2)) / max
  const points = days.map((d, i) => `${x(i)},${y(d.count)}`).join(' ')
  const total = days.reduce((s, d) => s + d.count, 0)
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Bookings per day for the last ${days.length} days, ${total} in total`}>
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={pad} x2={w - pad} y1={y(max * f)} y2={y(max * f)} className="chart-grid" />
        ))}
        <text x={4} y={y(max) + 4} className="chart-label">
          {max}
        </text>
        <text x={4} y={y(0) + 4} className="chart-label">
          0
        </text>
        <polyline points={points} className="chart-line" />
        {days.map((d, i) => (
          <circle key={d.day} cx={x(i)} cy={y(d.count)} r={3} className="chart-dot" />
        ))}
      </svg>
      <figcaption className="small muted">
        Last {days.length} days, one point per day. {total} booking{total === 1 ? '' : 's'} in total.
      </figcaption>
      <table className="visually-hidden">
        <caption>Bookings per day</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <th scope="row">{d.day}</th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

export default function AdminDashboard() {
  const stats = useAsync(adminGetStats, [])
  const log = useAsync(() => adminListAuditLog(5), [])
  const sample = useAsync(adminSampleStats, [])
  const s = stats.data

  return (
    <div className="stack-lg">
      <h1>Overview</h1>
      {sample.data && sample.data.workers > 0 && (
        <p className="sample-note" data-testid="overview-sample">
          <span>
            {sample.data.workers} sample workers, {sample.data.bookings} sample bookings and {sample.data.reviews} sample
            reviews are {sample.data.showSampleData ? 'shown' : 'hidden'}.{' '}
            <Link to="/admin/sample-data">Manage sample data</Link>
          </span>
        </p>
      )}
      {stats.error && <ErrorPanel message={stats.error} onRetry={stats.reload} />}
      {stats.loading && <SkeletonRows rows={2} />}
      {s && (
        <>
          <div className="stat-grid" data-testid="admin-kpis">
            <Link className="stat-tile" to="/admin/users">
              <span className="stat-value">{s.newUsersToday}</span>
              <span className="stat-label">New users today</span>
            </Link>
            <Link className="stat-tile" to="/admin/moderation">
              <span className="stat-value">{s.openReports}</span>
              <span className="stat-label">Open reports</span>
            </Link>
            <Link className="stat-tile" to="/admin/reviews?filter=reported">
              <span className="stat-value">{s.reviewsToModerate}</span>
              <span className="stat-label">Reviews to moderate</span>
            </Link>
            <Link className="stat-tile" to="/admin/bookings">
              <span className="stat-value">{s.bookingsThisWeek}</span>
              <span className="stat-label">Bookings this week</span>
            </Link>
          </div>

          <div className="split">
            <section className="card" aria-labelledby="chart-h">
              <h2 id="chart-h">Bookings per day</h2>
              <BookingsChart days={s.bookingsPerDay} />
            </section>
            <aside className="panel-sand" aria-labelledby="attention-h">
              <h2 id="attention-h">Needs attention</h2>
              <ul className="attention-list">
                {s.reportsOver48h > 0 && (
                  <li>
                    <Link to="/admin/moderation">
                      {s.reportsOver48h} report{s.reportsOver48h === 1 ? '' : 's'} over 48 hrs
                    </Link>
                  </li>
                )}
                {s.reviewsToModerate > 0 && (
                  <li>
                    <Link to="/admin/reviews?filter=reported">
                      {s.reviewsToModerate} reported review{s.reviewsToModerate === 1 ? '' : 's'}
                    </Link>
                  </li>
                )}
                {s.bookingsRequested > 0 && (
                  <li>
                    <Link to="/admin/bookings?status=requested">
                      {s.bookingsRequested} booking{s.bookingsRequested === 1 ? '' : 's'} waiting for a worker
                    </Link>
                  </li>
                )}
                {s.suspended > 0 && (
                  <li>
                    <Link to="/admin/users?status=suspended">
                      {s.suspended} suspended account{s.suspended === 1 ? '' : 's'}
                    </Link>
                  </li>
                )}
                {s.reportsOver48h + s.reviewsToModerate + s.bookingsRequested + s.suspended === 0 && <li>Nothing is waiting. All clear.</li>}
              </ul>
            </aside>
          </div>

          <section aria-labelledby="totals-h">
            <h2 id="totals-h">Platform totals</h2>
            <dl className="totals">
              <div>
                <dt>Registered users</dt>
                <dd>{s.usersTotal}</dd>
              </div>
              <div>
                <dt>Employers</dt>
                <dd>{s.employers}</dd>
              </div>
              <div>
                <dt>Workers</dt>
                <dd>{s.workers}</dd>
              </div>
              <div>
                <dt>Bookings</dt>
                <dd>{s.bookingsTotal}</dd>
              </div>
              <div>
                <dt>Pending requests</dt>
                <dd>{s.bookingsRequested}</dd>
              </div>
              <div>
                <dt>Completed</dt>
                <dd>{s.bookingsCompleted}</dd>
              </div>
              <div>
                <dt>Hidden reviews</dt>
                <dd>{s.hiddenReviews}</dd>
              </div>
            </dl>
          </section>
        </>
      )}

      <section aria-labelledby="recent-h">
        <div className="section-head">
          <h2 id="recent-h">Recent admin activity</h2>
          <Link to="/admin/activity">See all</Link>
        </div>
        {log.loading && <SkeletonRows />}
        {log.error && <ErrorPanel message={log.error} onRetry={log.reload} />}
        {log.data && log.data.length === 0 && <p className="muted">No admin actions recorded yet.</p>}
        {log.data && log.data.length > 0 && (
          <ul className="activity-list">
            {log.data.map((e) => (
              <li key={e.id}>
                <strong>{e.actorName ?? 'An admin'}</strong> {describeAction(e.action).toLowerCase()}
                <span className="small muted"> · {fmtDateTime(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
