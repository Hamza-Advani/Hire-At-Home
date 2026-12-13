import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { useAuth } from '../lib/auth'
import { isBackendConfigured, SERVICE_UNAVAILABLE } from '../lib/env'
import type { Role } from '../lib/types'
import { Loading } from './Status'

interface Props {
  children: ReactNode
  /** Allowed roles. Others get a 403-style page. */
  roles?: Role[]
}

export function Forbidden({ title = 'Access denied' }: { title?: string }) {
  return (
    <div className="page container" data-testid="forbidden">
      <p className="muted">Error 403</p>
      <h1>{title}</h1>
      <p>You do not have permission to view this page. If you think this is a mistake, contact support.</p>
      <Link className="btn" to="/">
        Go to the home page
      </Link>
    </div>
  )
}

/** Gate a page behind sign-in (and optionally a role). */
export function RequireAuth({ children, roles }: Props) {
  const { session, profile, loading } = useAuth()
  const location = useLocation()

  if (!isBackendConfigured) {
    return roles?.includes('admin') ? (
      <Forbidden />
    ) : (
      <div className="page container">
        <h1>Accounts are temporarily unavailable</h1>
        <p>{SERVICE_UNAVAILABLE}</p>
        <Link className="btn" to="/search">
          Browse workers
        </Link>
      </div>
    )
  }
  if (loading) return <div className="page container"><Loading /></div>
  if (!session) return <Navigate to="/signin" replace state={{ from: location.pathname + location.search }} />
  if (roles && (!profile || !roles.includes(profile.role))) return <Forbidden />
  return <>{children}</>
}
