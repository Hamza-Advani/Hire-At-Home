import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Adds the Google Search Console verification meta tag only when
 * VITE_GOOGLE_SITE_VERIFICATION is set, so no placeholder ships to production.
 */
function searchConsoleVerification(token: string | undefined): Plugin {
  return {
    name: 'search-console-verification',
    transformIndexHtml(html) {
      if (!token) return html
      const safe = token.replace(/[^A-Za-z0-9_-]/g, '')
      return html.replace(
        '</head>',
        `    <meta name="google-site-verification" content="${safe}" />\n  </head>`,
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // A production deployment must talk to the real backend. Fail the Vercel
  // production build instead of shipping a site that cannot sign anyone in.
  if (process.env.VERCEL_ENV === 'production' && !(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
    throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set for a production build.')
  }
  return {
    plugins: [react(), searchConsoleVerification(env.VITE_GOOGLE_SITE_VERIFICATION)],
    build: {
      // Source maps are only produced for the Sentry upload, never served publicly.
      sourcemap: process.env.SENTRY_AUTH_TOKEN ? 'hidden' : false,
      target: 'es2022',
    },
  }
})
