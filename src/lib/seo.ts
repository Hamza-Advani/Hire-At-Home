import { useEffect } from 'react'
import { config } from './env'

interface PageMeta {
  title: string
  description: string
  /** Path for the canonical URL, e.g. "/search". */
  path: string
  noIndex?: boolean
}

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

/** Sets a unique title, description, canonical URL and Open Graph tags per page. */
export function usePageMeta({ title, description, path, noIndex }: PageMeta): void {
  useEffect(() => {
    const fullTitle = title.includes('HireAtHome') ? title : `${title} | HireAtHome`
    const url = `${config.siteUrl}${path}`
    document.title = fullTitle
    setMeta('name', 'description', description)
    setMeta('name', 'robots', noIndex ? 'noindex, nofollow' : 'index, follow')
    setMeta('property', 'og:title', fullTitle)
    setMeta('property', 'og:description', description)
    setMeta('property', 'og:url', url)
    setMeta('name', 'twitter:title', fullTitle)
    setMeta('name', 'twitter:description', description)

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = url
  }, [title, description, path, noIndex])
}
