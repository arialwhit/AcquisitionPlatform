import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string }
        if (parsed.error) {
          friendly = `Database ${parsed.operationType || 'operation'} error on ${parsed.path || 'workspace'}: ${parsed.error}`
        }
      } catch {
        // Not a JSON FirestoreErrorInfo payload
      }
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-ink">
          <div className="w-full max-w-lg rounded-2xl border border-rule bg-surface p-6 shadow-sm">
            <h1 className="font-display text-xl font-extrabold">Something went wrong</h1>
            <p className="mt-2 break-words text-sm text-muted">{friendly}</p>
            <button
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-orange px-4 text-sm font-extrabold text-navy"
              onClick={() => window.location.reload()}
            >
              Reload workspace
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
