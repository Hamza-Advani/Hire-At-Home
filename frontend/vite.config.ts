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
  return {
    plugins: [react(), searchConsoleVerification(env.VITE_GOOGLE_SITE_VERIFICATION)],
    build: {
      // Source maps are only produced for the Sentry upload, never served publicly.
      sourcemap: process.env.SENTRY_AUTH_TOKEN ? 'hidden' : false,
      target: 'es2022',
    },
  }
})
