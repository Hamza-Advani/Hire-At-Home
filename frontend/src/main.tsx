import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { CrashFallback } from './components/CrashFallback'
import { ErrorBoundary } from './components/ErrorBoundary'
import { captureError, initMonitoringWhenIdle } from './lib/monitoring'
import '@fontsource/caladea/latin-700.css'
import '@fontsource/carlito/latin-400.css'
import '@fontsource/carlito/latin-700.css'
import './styles/global.css'
import './styles/components.css'

initMonitoringWhenIdle()
window.addEventListener('unhandledrejection', (e) => captureError(e.reason, { source: 'unhandledrejection' }))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary fallback={<CrashFallback />}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
