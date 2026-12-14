import { CalendarDays, Home, Search, User } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { useAuth } from '../lib/auth'
import { useTestFixtures } from '../lib/env'

interface Props {
  children: ReactNode
  /** Log in / Sign up, or the signed-in person (AccountNav). */
  accountNav?: ReactNode
}

/** Where "Bookings" and "Profile" lead for the signed-in role. */
function useRoleLinks() {
  const { session, profile } = useAuth()
  if (!session) return { bookings: '/signin', profile: '/signin' }
  if (profile?.role === 'worker') return { bookings: '/worker/requests', profile: '/worker/requests#account' }
  if (profile?.role === 'admin') return { bookings: '/admin/bookings', profile: '/admin/categories' }
  return { bookings: '/dashboard', profile: '/dashboard#account' }
}

/** Phone-only bottom tab bar (prototype: Home, Search, Bookings, Profile). */
function TabBar() {
  const links = useRoleLinks()
  return (
    <nav className="tab-bar" aria-label="Quick">
      <ul>
        <li>
          <NavLink to="/" end>
            <Home size={20} aria-hidden="true" />
            Home
          </NavLink>
        </li>
        <li>
          <NavLink to="/search">
            <Search size={20} aria-hidden="true" />
            Search
          </NavLink>
        </li>
        <li>
          <NavLink to={links.bookings} end>
            <CalendarDays size={20} aria-hidden="true" />
            Bookings
          </NavLink>
        </li>
        <li>
          <Link to={links.profile}>
            <User size={20} aria-hidden="true" />
            Profile
          </Link>
        </li>
      </ul>
    </nav>
  )
}

export function Layout({ children, accountNav }: Props) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      {useTestFixtures && (
        <div className="sample-banner" role="note">
          Local test build: workers shown are fictional test fixtures.
        </div>
      )}
      <header className="site-header">
        <div className="container">
          <Link to="/" className="brand" aria-label="HireAtHome home">
            <span className="brand-mark" aria-hidden="true">
              <Home size={18} />
            </span>
            HireAtHome
          </Link>
          <nav id="site-nav" className="site-nav" aria-label="Main">
            <ul>
              <li>
                <NavLink to="/search">Find workers</NavLink>
              </li>
              <li>
                <Link to="/help#how-it-works">How it works</Link>
              </li>
              <li>
                <Link to="/help#for-workers">For workers</Link>
              </li>
              <li>
                <Link to="/help#safety">Safety</Link>
              </li>
            </ul>
          </nav>
          {accountNav}
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="container">
          <ul>
            <li>
              <Link to="/help#how-it-works">How it works</Link>
            </li>
            <li>
              <Link to="/help#for-workers">For workers</Link>
            </li>
            <li>
              <Link to="/help#safety">Safety</Link>
            </li>
            <li>
              <Link to="/complaints">Report a problem</Link>
            </li>
            <li>
              <Link to="/privacy">Privacy</Link>
            </li>
            <li>
              <Link to="/terms">Terms</Link>
            </li>
          </ul>
          <p>
            HireAtHome serves Karachi. A CS-102 Web Technologies project at GU-Tech (Ghazali University School of
            Technology).
          </p>
        </div>
      </footer>
      <TabBar />
    </>
  )
}
