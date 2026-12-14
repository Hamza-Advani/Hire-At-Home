import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { useAuth } from '../lib/auth'
import { useTestFixtures } from '../lib/env'

interface Props {
  children: ReactNode
  /** Header links that depend on the signed-in user (requests, admin, account). */
  accountNav?: ReactNode
}

/** Account button shown in the header on phones, where the main nav is replaced by the tab bar. */
function HeaderAccount() {
  const { session } = useAuth()
  return (
    <Link className="header-account" to={session ? '/dashboard' : '/signin'}>
      {session ? 'Account' : 'Sign in'}
    </Link>
  )
}

/** Phone-only bottom tab bar (Design Guide, section 3). */
function TabBar() {
  const { session } = useAuth()
  return (
    <nav className="tab-bar" aria-label="Quick">
      <ul>
        <li>
          <NavLink to="/" end>
            Home
          </NavLink>
        </li>
        <li>
          <NavLink to="/search">Search</NavLink>
        </li>
        <li>
          <NavLink to={session ? '/dashboard' : '/signin'} state={session ? undefined : { from: '/dashboard' }}>
            Requests
          </NavLink>
        </li>
        <li>
          <NavLink to={session ? '/dashboard#account' : '/signin'}>Profile</NavLink>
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
            HireAt<span>Home</span>
          </Link>
          <nav id="site-nav" className="site-nav" aria-label="Main">
            <ul>
              <li>
                <NavLink to="/search">Find workers</NavLink>
              </li>
              {accountNav}
            </ul>
          </nav>
          <HeaderAccount />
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
              <Link to="/help#trust-and-safety">Trust and safety</Link>
            </li>
            <li>
              <Link to="/help">Help</Link>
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
            HireAtHome serves Karachi. A CS-102 Web Technologies project by Muhammad Hamza (032) and Taha Khurram (020),
            GU-Tech, Al-Ghazali University.
          </p>
        </div>
      </footer>
      <TabBar />
    </>
  )
}
