import { Link } from 'react-router'
import { usePageMeta } from '../lib/seo'

export default function HelpPage() {
  usePageMeta({
    title: 'Help',
    description: 'How HireAtHome works, how we keep employers and workers safe, and how to get help with a booking.',
    path: '/help',
  })
  return (
    <div className="page container stack prose">
      <h1>Help</h1>

      <section id="how-it-works" aria-labelledby="how-heading" className="stack">
        <h2 id="how-heading">How it works</h2>
        <ol>
          <li>
            <strong>Search.</strong> Type the work you need and choose your area. Compare ratings, reviews and hourly
            rates.
          </li>
          <li>
            <strong>Request.</strong> Choose a date and time and add a note. The worker accepts or declines.
          </li>
          <li>
            <strong>Connect.</strong> Once a worker accepts, both of you can see each other&apos;s phone number.
          </li>
          <li>
            <strong>Review.</strong> After the job is marked complete, employer and worker each leave a review.
          </li>
        </ol>
      </section>

      <section id="for-workers" aria-labelledby="workers-heading" className="stack">
        <h2 id="workers-heading">For workers</h2>
        <ol>
          <li>Sign up and choose <strong>Worker</strong>.</li>
          <li>Build your profile: category, area, experience, skills and the days you are free.</li>
          <li>Requests arrive in your inbox. Accept or decline each one; only you can answer your own requests.</li>
          <li>Once you accept, the household&apos;s number is shared with you, and yours with them.</li>
          <li>After the job, rate the household too. Workers can see how a household treats its staff.</li>
        </ol>
        <p>
          <a className="btn" href="/signin?mode=signup&amp;role=worker">
            Sign up as a worker
          </a>
        </p>
      </section>

      <section id="safety" aria-labelledby="trust-heading" className="stack">
        <h2 id="trust-heading">Safety</h2>
        <ul>
          <li>Phone numbers never appear in search results, and stay masked until the worker accepts your request.</li>
          <li>Your full address is shared only inside a confirmed booking.</li>
          <li>&ldquo;Phone verified&rdquo; means our team checked the number. &ldquo;Employer confirmed&rdquo; counts households with a completed booking. We never claim ID checks.</li>
          <li>Only people who completed a booking together can review each other, once per booking.</li>
          <li>Anyone signed in can report a review. Our team reviews every report and records each decision.</li>
          <li>Accounts that break the rules can be suspended. Suspended workers do not appear in search.</li>
          <li>Never pay in advance for a job that has not started.</li>
        </ul>
      </section>

      <section aria-labelledby="contact-heading" className="card panel-sand stack">
        <h2 id="contact-heading">Still need help?</h2>
        <p>Tell us what happened and our team will reply on your account.</p>
        <p>
          <Link className="btn" to="/complaints">
            Report a problem
          </Link>
        </p>
      </section>
    </div>
  )
}
