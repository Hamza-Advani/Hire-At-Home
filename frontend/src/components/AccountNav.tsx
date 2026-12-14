import { LogOut } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../lib/auth'
import type { Role } from '../lib/types'
import { Avatar } from './ui'

const ROLE_LABEL: Record<Role, string> = {
  employer: 'Household',
  worker: 'Worker',
  admin: 'Admin',
}

/** Right side of the header: Log in / Sign up, or the signed-in person. */
export function AccountNav() {
  const { session, profile, signOut } = useAuth()
  const navigate = useNavigate()

  if (!session) {
    return (
      <div className="header-actions">
        <Link className="btn btn-secondary btn-small btn-login" to="/signin">
          Log in
        </Link>
        <Link className="btn btn-small" to="/signin?mode=signup">
          Sign up
        </Link>
      </div>
    )
  }

  const name = profile?.fullName?.trim() || 'Your account'
  const home = profile?.role === 'admin' ? '/admin' : profile?.role === 'worker' ? '/worker/requests' : '/dashboard'
  return (
    <div className="header-actions">
      <Link className="header-user" to={home} aria-label={`${name}, ${profile ? ROLE_LABEL[profile.role] : ''} dashboard`}>
        <Avatar name={name} size="sm" />
        <span className="header-user-text">
          <strong>{name}</strong>
          {profile && <small>{ROLE_LABEL[profile.role]}</small>}
        </span>
      </Link>
      <button
        type="button"
        className="btn btn-secondary btn-small btn-icon"
        aria-label="Log out"
        title="Log out"
        onClick={async () => {
          await signOut()
          navigate('/')
        }}
      >
        <LogOut size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
