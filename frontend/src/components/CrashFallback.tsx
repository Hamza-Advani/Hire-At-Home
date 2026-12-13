/** Shown by the top-level error boundary when rendering throws unexpectedly. */
export function CrashFallback() {
  return (
    <div className="container page" role="alert">
      <h1>Something went wrong</h1>
      <p>Sorry, this page hit an unexpected error. Our team has been notified.</p>
      <a className="btn" href="/">
        Reload HireAtHome
      </a>
    </div>
  )
}
