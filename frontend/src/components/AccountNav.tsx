import { NavLink, useNavigate } from 'react-router'
import { useAuth } from '../lib/auth'

/** Header links after "Find workers": Requests, Help, then the amber Account button (Design Guide header). */
export function AccountNav() {
  const { session, profile, signOut } = useAuth()
  const navigate = useNavigate()

  return (
    <>
      <li>
        <NavLink to={session ? '/dashboard' : '/signin'}>Requests</NavLink>
      </li>
      <li>
        <NavLink to="/help">Help</NavLink>
      </li>
      {profile?.role === 'admin' && (
        <li>
          <NavLink to="/admin">Admin</NavLink>
        </li>
      )}
      {session ? (
        <>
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
          <li>
            <NavLink className="account-button" to="/dashboard#account">
              Account
            </NavLink>
          </li>
        </>
      ) : (
        <li>
          <NavLink className="account-button" to="/signin">
            Sign in
          </NavLink>
        </li>
      )}
    </>
  )
}
