import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * Last line of defence: a plain screen instead of a blank page. Nothing is deleted here: "Back to home" only
 * changes the address and draws the app again, so saved games and data stay as they are.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen failed', error, info.componentStack)
  }

  home = () => {
    location.hash = '#/'
    this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="page" role="alert" style={{ justifyContent: 'center', textAlign: 'center' }}>
        <h1>Something went wrong</h1>
        <p className="dim">Your games and settings are still saved on this phone.</p>
        <button className="btn primary big wide" onClick={() => location.reload()}>Reload</button>
        <button className="btn wide" onClick={this.home}>Back to home</button>
      </main>
    )
  }
}
