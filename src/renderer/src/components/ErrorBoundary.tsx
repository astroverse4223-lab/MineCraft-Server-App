/** Top-level error boundary so a render error in one page never blanks the app. */
import React from 'react'

interface State {
  error: Error | null
}

export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Surfaced in the dev console; a production build could forward this to logs.
    console.error('Renderer error:', error, info)
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return (
        <div className="card empty-state" style={{ margin: 24 }}>
          <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>Something went wrong</div>
          <div className="text-muted" style={{ maxWidth: 480 }}>{this.state.error.message}</div>
          <button className="btn btn-primary" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
