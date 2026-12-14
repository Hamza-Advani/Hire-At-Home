import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { listComplaints } from '../../lib/account'
import { adminListReviews, adminModerateReview, adminWarnUser, type AdminReview } from '../../lib/admin'
import { useAsync } from '../../lib/useAsync'
import { ErrorPanel, fmtDate, Notice, ReasonActions, SkeletonRows, type ReasonAction } from './shared'

type Filter = 'all' | 'reported' | 'published' | 'hidden'
const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'reported', label: 'Reported' },
  { key: 'all', label: 'All' },
  { key: 'published', label: 'Published' },
  { key: 'hidden', label: 'Hidden' },
]

async function load() {
  const [reviews, reports] = await Promise.all([adminListReviews(), listComplaints()])
  const reported = new Set(
    reports.filter((r) => r.targetType === 'review' && r.status !== 'resolved' && r.targetId).map((r) => r.targetId as string),
  )
  return { reviews, reported }
}

function ReviewDetail({ review, onChanged }: { review: AdminReview; onChanged: (m: string) => void }) {
  const actions: ReasonAction[] = [
    review.status === 'hidden'
      ? { key: 'approve', label: 'Publish again', run: (r) => adminModerateReview(review.id, 'approve', r) }
      : { key: 'hide', label: 'Hide review', kind: 'accent', run: (r) => adminModerateReview(review.id, 'hide', r) },
  ]
  if (review.status === 'published') {
    actions.unshift({ key: 'approve', label: 'Approve', run: (r) => adminModerateReview(review.id, 'approve', r) })
  }
  if (review.reviewerId) {
    const reviewer = review.reviewerId
    actions.push({ key: 'warn', label: 'Warn reviewer', kind: 'danger', run: (r) => adminWarnUser(reviewer, r) })
  }
  return (
    <aside className="detail-panel" aria-labelledby="review-detail-h">
      <h2 id="review-detail-h">Review</h2>
      <p className="small muted">
        {review.reviewerName ?? 'Unknown'} about {review.revieweeName ?? 'unknown'} · {fmtDate(review.createdAt)}
      </p>
      <div className="quote-box">
        <p aria-label={`${review.rating} out of 5 stars`}>
          {'★'.repeat(review.rating)}
          {'☆'.repeat(5 - review.rating)}
        </p>
        <p>
          <em>{review.comment ?? '(no written comment)'}</em>
        </p>
      </div>
      <ReasonActions actions={actions} onDone={onChanged} />
    </aside>
  )
}

export default function AdminReviews() {
  const [params, setParams] = useSearchParams()
  const filter = (FILTERS.find((f) => f.key === params.get('filter'))?.key ?? 'all') as Filter
  const { data, loading, error, reload } = useAsync(load, [])
  const [selected, setSelected] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const reviews = (data?.reviews ?? []).filter((r) =>
    filter === 'all' ? true : filter === 'reported' ? data?.reported.has(r.id) : r.status === filter,
  )
  const current = data?.reviews.find((r) => r.id === selected) ?? null

  return (
    <div className="stack-lg">
      <div className="section-head">
        <h1>Review moderation</h1>
        <div className="segmented" role="group" aria-label="Filter reviews">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setParams(f.key === 'all' ? {} : { filter: f.key })}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <p className="muted">Hidden reviews are removed from public profiles and from the worker&apos;s rating. Every action is logged.</p>
      <Notice message={msg} />
      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorPanel message={error} onRetry={reload} />}
      {data && (
        <div className="split split-detail">
          <div>
            {reviews.length === 0 ? (
              <div className="empty-state">
                <p className="empty-title">No reviews here</p>
                <p className="muted">Try another filter.</p>
              </div>
            ) : (
              <ul className="row-list">
                {reviews.map((r) => (
                  <li key={r.id} className={r.id === selected ? 'is-selected' : ''}>
                    <button type="button" className="row-button" onClick={() => setSelected(r.id)}>
                      <span>
                        <strong>{r.reviewerName ?? 'Unknown'}</strong> → {r.revieweeName ?? 'unknown'}
                        <span className="small muted block">
                          {r.rating}/5 · {r.comment ? `${r.comment.slice(0, 70)}${r.comment.length > 70 ? '…' : ''}` : 'no comment'}
                        </span>
                      </span>
                      <span className="pill-row">
                        {data.reported.has(r.id) && <span className="pill pill-danger">Reported</span>}
                        <span className={r.status === 'hidden' ? 'pill pill-mist' : 'pill pill-teal'}>{r.status === 'hidden' ? 'Hidden' : 'Published'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {current && (
            <ReviewDetail
              key={current.id + current.status}
              review={current}
              onChanged={(text) => {
                setMsg({ kind: 'success', text })
                reload()
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}
