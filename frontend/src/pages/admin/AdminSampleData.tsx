import { useState, type FormEvent } from 'react'
import { adminRemoveSampleData, adminSampleStats, adminSetSampleVisibility, REMOVE_SAMPLE_PHRASE } from '../../lib/admin'
import { friendlyError } from '../../lib/errors'
import { useAsync } from '../../lib/useAsync'
import { ErrorPanel, Notice, ReasonActions, SkeletonRows } from './shared'

/**
 * Sample data tab (prototype screen 10): counts, show or hide every sample
 * profile at once, and remove them for good behind a typed confirmation.
 * The database checks the phrase and admin rights again.
 */
export default function AdminSampleData() {
  const stats = useAsync(adminSampleStats, [])
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [phrase, setPhrase] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  async function remove(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (phrase !== REMOVE_SAMPLE_PHRASE) {
      setMsg({ kind: 'error', text: `Type ${REMOVE_SAMPLE_PHRASE} exactly to confirm.` })
      return
    }
    if (reason.trim().length < 3) {
      setMsg({ kind: 'error', text: 'Please give a short reason (at least 3 characters).' })
      return
    }
    if (!window.confirm('Delete every sample profile, booking and review? This cannot be undone.')) return
    setBusy(true)
    try {
      const n = await adminRemoveSampleData(phrase, reason.trim())
      setMsg({
        kind: 'success',
        text: `Removed ${n.workers ?? 0} workers, ${n.people ?? 0} accounts, ${n.bookings ?? 0} bookings and ${n.reviews ?? 0} reviews.`,
      })
      setPhrase('')
      setReason('')
      stats.reload()
    } catch (err) {
      setMsg({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <h1>Sample data</h1>
      <p className="muted">
        Sample profiles are fictional and marked &ldquo;Sample&rdquo; everywhere. They use unallocated 0399 numbers and
        no addresses.
      </p>
      <Notice message={msg} />
      {stats.loading ? (
        <SkeletonRows />
      ) : stats.error ? (
        <ErrorPanel message={stats.error} onRetry={stats.reload} />
      ) : (
        stats.data && (
          <>
            <ul className="stat-grid plain-list" data-testid="sample-stats">
              {[
                ['Sample workers', stats.data.workers],
                ['Sample accounts', stats.data.people],
                ['Sample bookings', stats.data.bookings],
                ['Sample reviews', stats.data.reviews],
              ].map(([label, value]) => (
                <li key={label} className="stat-tile">
                  <span className="stat-value">{value}</span>
                  <span className="stat-label">{label}</span>
                </li>
              ))}
            </ul>

            <section className="card panel-pad stack" aria-labelledby="vis-heading">
              <h2 id="vis-heading" className="panel-title">
                Visibility
              </h2>
              <p data-testid="sample-visibility">
                Sample profiles are currently <strong>{stats.data.showSampleData ? 'shown' : 'hidden'}</strong> in search
                and on profile pages.
              </p>
              <ReasonActions
                onDone={(text) => {
                  setMsg({ kind: 'success', text })
                  stats.reload()
                }}
                actions={[
                  stats.data.showSampleData
                    ? {
                        key: 'hide',
                        label: 'Hide sample profiles',
                        kind: 'secondary',
                        run: (r) => adminSetSampleVisibility(false, r),
                      }
                    : { key: 'show', label: 'Show sample profiles', run: (r) => adminSetSampleVisibility(true, r) },
                ]}
              />
            </section>

            <form className="card panel-pad stack danger-zone" onSubmit={remove} noValidate aria-labelledby="rm-heading">
              <h2 id="rm-heading" className="panel-title">
                Remove all sample data
              </h2>
              <p className="small">
                Deletes every sample worker and household profile, with their bookings and reviews. Admin accounts are
                never removed. The matching sign-in records are deleted by the seed script&apos;s <code>--remove</code>{' '}
                option, which needs the service key and is run by the project owner. This cannot be undone.
              </p>
              <div className="field">
                <label htmlFor="rm-phrase">
                  Type <code>{REMOVE_SAMPLE_PHRASE}</code> to confirm
                </label>
                <input
                  id="rm-phrase"
                  type="text"
                  autoComplete="off"
                  value={phrase}
                  onChange={(e) => setPhrase(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="rm-reason">Reason (saved to the activity log)</label>
                <input id="rm-reason" type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-danger" disabled={busy || phrase !== REMOVE_SAMPLE_PHRASE}>
                {busy ? 'Removing…' : 'Remove all sample data'}
              </button>
            </form>
          </>
        )
      )}
    </div>
  )
}
