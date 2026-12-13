import { NavLink, useNavigate } from 'react-router'
import { useAuth } from '../lib/auth'

/** Header links that depend on who is signed in. */
export function AccountNav() {
  const { session, profile, signOut } = useAuth()
  const navigate = useNavigate()

  if (!session) {
    return (
      <li>
        <NavLink to="/signin">Sign in</NavLink>
      </li>
    )
  }
  return (
    <>
      <li>
        <NavLink to="/dashboard">Dashboard</NavLink>
      </li>
      {profile?.role === 'admin' && (
        <li>
          <NavLink to="/admin">Admin</NavLink>
        </li>
      )}
      <li>
        <button
          type="button"
          className="link-button"
          onClick={async () => {
            await signOut()
            navigate('/')
          }}
        >
          Sign out
        </button>
      </li>
    </>
  )
}
