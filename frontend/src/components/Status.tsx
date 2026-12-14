import type { ReactNode } from 'react'

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p>
        <strong>{title}</strong>
      </p>
      {children}
    </div>
  )
}

export function Alert({
  kind = 'info',
  children,
}: {
  kind?: 'info' | 'success' | 'error' | 'warning'
  children: ReactNode
}) {
  return (
    <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

/** One line explaining the "Sample" badge, shown wherever sample workers are listed. */
export function SampleNotice() {
  return (
    <p className="sample-note" data-testid="sample-notice">
      Profiles marked <strong>Sample</strong> are fictional examples, not real workers. They will be removed before real
      users join.
    </p>
  )
}

export function SampleBadge() {
  return (
    <span className="badge badge-sample" title="Sample profile for demonstration. It will be removed before launch.">
      Sample
    </span>
  )
}
