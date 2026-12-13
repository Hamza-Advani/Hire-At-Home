import { Component, type ErrorInfo, type ReactNode } from 'react'
import { captureError } from '../lib/monitoring'

interface Props {
  fallback: ReactNode
  children: ReactNode
}

/** Catches render errors, reports them to Sentry and shows a friendly fallback. */
export class ErrorBoundary extends Component<Props, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    captureError(error, { componentStack: info.componentStack })
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}
