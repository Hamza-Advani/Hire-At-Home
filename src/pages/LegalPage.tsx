import { DRAFT_NOTICE, PRIVACY, TERMS } from '../data/legal'
import { Alert } from '../components/Status'
import { usePageMeta } from '../lib/seo'

export default function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const doc = kind === 'privacy' ? PRIVACY : TERMS
  usePageMeta({
    title: doc.title,
    description:
      kind === 'privacy'
        ? 'How HireAtHome collects, uses and protects your information, including when worker phone numbers are shown.'
        : 'The terms for using HireAtHome to book or offer home services in Karachi.',
    path: `/${kind}`,
  })
  return (
    <article className="page container narrow legal">
      <h1>{doc.title}</h1>
      <Alert kind="warning">{DRAFT_NOTICE}</Alert>
      <p className="muted small">Last updated: {doc.updated}</p>
      <p>{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.heading}>
          <h2>{s.heading}</h2>
          {s.paragraphs.length > 1 ? (
            <ul>
              {s.paragraphs.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p>{s.paragraphs[0]}</p>
          )}
        </section>
      ))}
    </article>
  )
}
