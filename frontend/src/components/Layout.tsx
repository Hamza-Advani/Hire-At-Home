import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useTestFixtures } from '../lib/env'

export interface NavItem {
  to: string
  label: string
}

const BASE_NAV: NavItem[] = [
  { to: '/', label: 'Home' },
  { to: '/search', label: 'Find workers' },
  { to: '/complaints', label: 'Complaints' },
]

interface Props {
  children: ReactNode
  /** Extra links that depend on the signed-in user (dashboard, admin, sign in/out). */
  accountNav?: ReactNode
}

export function Layout({ children, accountNav }: Props) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const [lastPath, setLastPath] = useState(location.pathname)
  if (lastPath !== location.pathname) {
    // Close the mobile menu after navigating.
    setLastPath(location.pathname)
    setOpen(false)
  }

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
          <Link to="/" className="brand">
            HireAtHome
          </Link>
          <button
            type="button"
            className="btn btn-secondary btn-small nav-toggle"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen((o) => !o)}
          >
            Menu
          </button>
          <nav id="site-nav" className="site-nav" aria-label="Main" data-open={open}>
            <ul>
              {BASE_NAV.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.to === '/'}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
              {accountNav}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="container">
          <ul>
            <li>
              <Link to="/privacy">Privacy</Link>
            </li>
            <li>
              <Link to="/terms">Terms</Link>
            </li>
            <li>
              <Link to="/complaints">Report a problem</Link>
            </li>
            <li>
              <a href="https://github.com/Hamza-Advani/Hire-At-Home" rel="noopener noreferrer" target="_blank">
                Source code
              </a>
            </li>
          </ul>
          <p>HireAtHome serves Karachi only. A CS-102 Web Technologies project, GU-Tech (Al-Ghazali University).</p>
        </div>
      </footer>
    </>
  )
}
