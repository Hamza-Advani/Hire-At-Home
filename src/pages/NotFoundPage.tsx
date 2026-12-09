import { Link } from 'react-router'
import { usePageMeta } from '../lib/seo'

export default function NotFoundPage() {
  usePageMeta({
    title: 'Page not found',
    description: 'The page you were looking for does not exist on HireAtHome.',
    path: '/404',
    noIndex: true,
  })
  return (
    <div className="page container">
      <h1>Page not found</h1>
      <p>We could not find that page. It may have moved.</p>
      <Link className="btn" to="/">
        Go to the home page
      </Link>
    </div>
  )
}
