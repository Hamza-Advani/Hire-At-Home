import { useState } from 'react'
import { adminListAuditLog, describeAction } from '../../lib/admin'
import { useAsync } from '../../lib/useAsync'
import { ErrorPanel, fmtDateTime, SkeletonRows } from './shared'

const TARGETS = ['user', 'review', 'report', 'booking'] as const

/** Read-only view of audit_logs. Rows are written only by database functions. */
export default function AdminActivity() {
  const { data, loading, error, reload } = useAsync(() => adminListAuditLog(300), [])
  const [target, setTarget] = useState('')
  const rows = (data ?? []).filter((e) => !target || e.targetType === target)

  return (
    <div className="stack-lg">
      <h1>Activity log</h1>
      <p className="muted">Every admin action is recorded with the person, time and reason. The log cannot be edited or deleted from the app.</p>
      <div className="filter-row">
        <div className="field">
          <label htmlFor="a-target">Show actions on</label>
          <select id="a-target" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Everything</option>
            {TARGETS.map((t) => (
              <option key={t} value={t}>
                {t[0].toUpperCase() + t.slice(1)}s
              </option>
            ))}
          </select>
        </div>
      </div>
      {loading && <SkeletonRows rows={5} />}
      {error && <ErrorPanel message={error} onRetry={reload} />}
      {data && rows.length === 0 && (
        <div className="empty-state">
          <p className="empty-title">No actions recorded</p>
          <p className="muted">Moderation, suspensions and role changes will appear here.</p>
        </div>
      )}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="data-table" data-testid="activity-table">
            <caption className="visually-hidden">Admin activity log</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Admin</th>
                <th scope="col">Action</th>
                <th scope="col">Target</th>
                <th scope="col">Reason</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td>{fmtDateTime(e.createdAt)}</td>
                  <td>{e.actorName ?? (e.actorId ? e.actorId.slice(0, 8) : 'Deleted account')}</td>
                  <td>{describeAction(e.action)}</td>
                  <td>
                    {e.targetType} <code className="small">{e.targetId.slice(0, 8)}</code>
                  </td>
                  <td>{e.reason ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
