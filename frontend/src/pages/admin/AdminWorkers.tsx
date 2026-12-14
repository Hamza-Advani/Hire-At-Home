import { useState } from 'react'
import { Link } from 'react-router'
import { SampleBadge } from '../../components/Status'
import { TrustBadges } from '../../components/ui'
import { adminListWorkers, adminSetWorkerFlags, type AdminWorker } from '../../lib/admin'
import { useAsync } from '../../lib/useAsync'
import { useReferenceData } from '../../lib/useReferenceData'
import { ErrorPanel, Notice, ReasonActions, SkeletonRows } from './shared'

type Filter = 'all' | 'unverified' | 'hidden' | 'sample'

/**
 * Workers tab (prototype screen 10): check a phone and give the badge, hide
 * or show a profile, mark sample rows. Every change needs a reason and is
 * written to the activity log by admin_set_worker_flags.
 */
export default function AdminWorkers() {
  const workers = useAsync(adminListWorkers, [])
  const { areas, services } = useReferenceData()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<AdminWorker | null>(null)
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const list = (workers.data ?? []).filter(
    (w) =>
      (filter === 'all' ||
        (filter === 'unverified' && !w.phoneVerified) ||
        (filter === 'hidden' && w.isHidden) ||
        (filter === 'sample' && w.isSample)) &&
      w.fullName.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <div className="stack">
      <h1>Workers</h1>
      <p className="muted">
        &ldquo;Phone verified&rdquo; is given only after you have called the number yourself. Hidden profiles disappear
        from search and profile pages; their bookings are kept.
      </p>
      <Notice message={msg} />
      <div className="search-head">
        <div className="field">
          <label htmlFor="w-q">Search by name</label>
          <input id="w-q" type="search" value={query} maxLength={60} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="w-f">Show</label>
          <select id="w-f" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="all">All workers</option>
            <option value="unverified">Phone not verified</option>
            <option value="hidden">Hidden</option>
            <option value="sample">Sample</option>
          </select>
        </div>
      </div>

      {workers.loading ? (
        <SkeletonRows />
      ) : workers.error ? (
        <ErrorPanel message={workers.error} onRetry={workers.reload} />
      ) : (
        <div className="split">
          <table className="bookings-table" data-testid="admin-workers">
            <caption className="visually-hidden">Workers</caption>
            <thead>
              <tr>
                <th scope="col">Worker</th>
                <th scope="col">Badges</th>
                <th scope="col">State</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((w) => (
                <tr key={w.id}>
                  <td data-label="Worker">
                    <strong>{w.fullName}</strong>
                    <br />
                    <span className="small muted">
                      {services.find((s) => s.id === w.serviceId)?.name ?? 'No category'} ·{' '}
                      {areas.find((a) => a.id === w.areaId)?.name ?? 'No area'}
                    </span>
                  </td>
                  <td data-label="Badges">
                    <TrustBadges phoneVerified={w.phoneVerified} employersConfirmed={0} compact />
                    {!w.phoneVerified && <span className="small muted">Not verified</span>}
                  </td>
                  <td data-label="State">
                    {w.isHidden ? <span className="chip chip-declined">Hidden</span> : <span className="chip chip-accepted">Visible</span>}{' '}
                    {w.isSample && <SampleBadge />}
                  </td>
                  <td data-label="Actions">
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      aria-label={`Manage ${w.fullName}`}
                      onClick={() => {
                        setSelected(w)
                        setMsg(null)
                      }}
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {selected && (
            <aside className="card panel-pad stack" aria-labelledby="manage-heading" data-testid="manage-worker">
              <h2 id="manage-heading" className="panel-title">
                {selected.fullName}
              </h2>
              <p className="small">
                <Link to={`/workers/${selected.slug || selected.id}`}>Open public profile</Link>
              </p>
              <ReasonActions
                key={selected.id}
                onDone={(text) => {
                  setMsg({ kind: 'success', text })
                  setSelected(null)
                  workers.reload()
                }}
                actions={[
                  selected.phoneVerified
                    ? {
                        key: 'unverify',
                        label: 'Remove Phone verified badge',
                        kind: 'secondary',
                        run: (r) => adminSetWorkerFlags(selected.id, { phoneVerified: false }, r),
                      }
                    : {
                        key: 'verify',
                        label: 'Give Phone verified badge',
                        run: (r) => adminSetWorkerFlags(selected.id, { phoneVerified: true }, r),
                      },
                  selected.isHidden
                    ? {
                        key: 'show',
                        label: 'Show profile again',
                        run: (r) => adminSetWorkerFlags(selected.id, { hidden: false }, r),
                      }
                    : {
                        key: 'hide',
                        label: 'Hide profile',
                        kind: 'danger',
                        run: (r) => adminSetWorkerFlags(selected.id, { hidden: true }, r),
                      },
                  {
                    key: 'sample',
                    label: selected.isSample ? 'Mark as a real profile' : 'Mark as sample',
                    kind: 'secondary',
                    run: (r) => adminSetWorkerFlags(selected.id, { isSample: !selected.isSample }, r),
                  },
                ]}
              />
              <button type="button" className="btn btn-small btn-secondary" onClick={() => setSelected(null)}>
                Close
              </button>
            </aside>
          )}
        </div>
      )}
    </div>
  )
}
