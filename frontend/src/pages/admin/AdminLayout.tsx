import { NavLink, Outlet } from 'react-router'
import { usePageMeta } from '../../lib/seo'

// Tab order from the prototype (screen 10).
const NAV = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/workers', label: 'Workers' },
  { to: '/admin/bookings', label: 'Bookings' },
  { to: '/admin/reviews', label: 'Reviews' },
  { to: '/admin/moderation', label: 'Reports' },
  { to: '/admin/categories', label: 'Categories and areas' },
  { to: '/admin/sample-data', label: 'Sample data' },
  { to: '/admin/activity', label: 'Activity log' },
] as const

/**
 * Admin console shell: a sidebar that is always visible on desktop and turns
 * into a scrollable tab row on tablet and phone (Design Guide, section 15).
 * Access is checked by RequireAuth in App.tsx and again by every database
 * function, so hiding this UI is never the only protection.
 */
export default function AdminLayout() {
  usePageMeta({ title: 'Admin console', description: 'HireAtHome admin console.', path: '/admin', noIndex: true })
  return (
    <div className="container page account-shell">
      <nav className="side-nav" aria-label="Admin sections">
        <p className="side-nav-title">Admin console</p>
        <ul>
          {NAV.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} end={'end' in item ? item.end : false}>
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="account-main" data-testid="admin-console">
        <Outlet />
      </div>
    </div>
  )
}
