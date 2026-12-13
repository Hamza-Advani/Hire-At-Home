import { useState } from 'react'
import { Link } from 'react-router'
import { listComplaints } from '../../lib/account'
import { adminGetReview, adminModerateReview, adminResolveComplaint, adminWarnUser, reportLabel } from '../../lib/admin'
import type { Complaint, ReportStatus } from '../../lib/types'
import { useAsync } from '../../lib/useAsync'
import { ErrorPanel, fmtDateTime, Notice, ReasonActions, SkeletonRows, type ReasonAction } from './shared'

const STATUS_LABEL: Record<ReportStatus, string> = { open: 'Open', in_review: 'In review', resolved: 'Closed' }

export function ReportStatusPill({ status }: { status: ReportStatus }) {
  const cls = status === 'resolved' ? 'pill pill-mist' : status === 'in_review' ? 'pill pill-amber' : 'pill pill-teal'
  return <span className={cls}>{STATUS_LABEL[status]}</span>
}

function itemLabel(c: Complaint): string {
  if (c.targetType === 'review') return 'Review'
  if (c.targetType === 'user') return 'User account'
  if (c.targetType === 'booking' || c.bookingId) return 'Booking'
  return 'General'
}

/** Shows the reported review in full before any action (Design Guide, section 16). */
function ReviewTarget({ id, onChanged }: { id: string; onChanged: (msg: string) => void }) {
  const { data, loading, error, reload } = useAsync(() => adminGetReview(id), [id])
  if (loading) return <SkeletonRows rows={1} />
  if (error) return <ErrorPanel message={error} onRetry={reload} />
  if (!data) return <p className="muted">This review no longer exists.</p>
  const actions: ReasonAction[] = [
    { key: 'approve', label: 'Approve', run: (r) => adminModerateReview(id, 'approve', r) },
    { key: 'hide', label: 'Hide review', kind: 'accent', run: (r) => adminModerateReview(id, 'hide', r) },
  ]
  if (data.reviewerId) {
    const reviewer = data.reviewerId
    actions.push({ key: 'warn', label: 'Warn user', kind: 'danger', run: (r) => adminWarnUser(reviewer, r) })
  }
  return (
    <ReasonActions
      actions={actions}
      onDone={(m) => {
        reload()
        onChanged(m)
      }}
    >
      <div className="quote-box">
        <p className="small muted">
          {'★'.repeat(data.rating)}
          {'☆'.repeat(5 - data.rating)} · by {data.reviewerName ?? 'unknown'} about {data.revieweeName ?? 'unknown'} ·{' '}
          {data.status === 'hidden' ? 'currently hidden' : 'currently published'}
        </p>
        <p>
          <em>{data.comment ?? '(no written comment)'}</em>
        </p>
      </div>
    </ReasonActions>
  )
}

function ReportDetail({ report, onChanged }: { report: Complaint; onChanged: (msg: string) => void }) {
  const statusActions: ReasonAction[] = [
    ...(report.status !== 'in_review'
      ? [{ key: 'in_review', label: 'Mark in review', kind: 'secondary' as const, run: (r: string) => adminResolveComplaint(report.id, 'in_review', r) }]
      : []),
    ...(report.status !== 'resolved'
      ? [{ key: 'resolve', label: 'Close report', run: (r: string) => adminResolveComplaint(report.id, 'resolved', r) }]
      : [{ key: 'reopen', label: 'Reopen', kind: 'secondary' as const, run: (r: string) => adminResolveComplaint(report.id, 'open', r) }]),
  ]
  return (
    <aside className="detail-panel" aria-labelledby="report-detail-h" data-testid="report-detail">
      <h2 id="report-detail-h">{reportLabel(report.refNo, report.id)}</h2>
      <p className="small muted">
        {report.subject} · <ReportStatusPill status={report.status} /> · {fmtDateTime(report.createdAt)}
      </p>
      <div className="quote-box">
        <p className="label">Reporter&apos;s message</p>
        <p>{report.message}</p>
      </div>
      {report.bookingId && (
        <p className="small">
          Booking: <code>{report.bookingId.slice(0, 8)}</code> ·{' '}
          <Link to={`/admin/bookings?id=${report.bookingId}`}>open in bookings</Link>
        </p>
      )}
      {report.adminNote && <p className="small muted">Last note: {report.adminNote}</p>}
      {report.targetType === 'review' && report.targetId && (
        <section aria-label="Reported review" className="stack">
          <h3>Reported review</h3>
          <ReviewTarget id={report.targetId} onChanged={onChanged} />
        </section>
      )}
      <section aria-label="Report status" className="stack">
        <h3>Report status</h3>
        <ReasonActions actions={statusActions} onDone={onChanged} label="Note (saved to the report and activity log)" />
      </section>
    </aside>
  )
}

export default function AdminReports() {
  const { data, loading, error, reload } = useAsync(listComplaints, [])
  const [filter, setFilter] = useState<'active' | 'all'>('active')
  const [selected, setSelected] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const reports = (data ?? []).filter((c) => filter === 'all' || c.status !== 'resolved')
  const current = (data ?? []).find((c) => c.id === selected) ?? null

  return (
    <div className="stack-lg">
      <div className="section-head">
        <h1>Reports queue</h1>
        <div className="segmented" role="group" aria-label="Show reports">
          <button type="button" aria-pressed={filter === 'active'} onClick={() => setFilter('active')}>
            Open
          </button>
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
            All
          </button>
        </div>
      </div>
      <Notice message={msg} />
      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorPanel message={error} onRetry={reload} />}
      {data && (
        <div className="split split-detail">
          <div>
            {reports.length === 0 ? (
              <div className="empty-state">
                <p className="empty-title">No {filter === 'active' ? 'open ' : ''}reports</p>
                <p className="muted">New reports from users will appear here.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <caption className="visually-hidden">Reports. Choose a row to read it in full.</caption>
                  <thead>
                    <tr>
                      <th scope="col">ID</th>
                      <th scope="col">Reason</th>
                      <th scope="col">Reported item</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.map((c) => (
                      <tr key={c.id} aria-selected={c.id === selected}>
                        <td>
                          <button type="button" className="link-button" onClick={() => setSelected(c.id)}>
                            {reportLabel(c.refNo, c.id)}
                          </button>
                        </td>
                        <td>{c.subject}</td>
                        <td>{itemLabel(c)}</td>
                        <td>
                          <ReportStatusPill status={c.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {current ? (
            <ReportDetail
              key={current.id}
              report={current}
              onChanged={(text) => {
                setMsg({ kind: 'success', text })
                reload()
              }}
            />
          ) : (
            reports.length > 0 && <p className="muted detail-hint">Choose a report to read it in full. Nothing is acted on from the list.</p>
          )}
        </div>
      )}
    </div>
  )
}
