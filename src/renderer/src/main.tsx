import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './styles/theme.css'
import './styles/globals.css'
import './i18n'

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error }
  }

  render() {
    if (this.state.hasError) {
      const errorInfo = this.state.error?.message || 'Unknown error'
      const stack = this.state.error?.stack || ''
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100vh',
          margin: 0,
          background: '#1a1a2e',
          color: '#e0e0e0',
          fontFamily: 'Inter, sans-serif',
          padding: '2rem',
          boxSizing: 'border-box'
        }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⚠️</div>
          <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.5rem', fontWeight: 600 }}>Application Error</h1>
          <p style={{ opacity: 0.7, marginBottom: '1.5rem' }}>Something went wrong while rendering the app.</p>
          <div style={{
            background: '#16213e',
            borderRadius: '8px',
            padding: '1rem',
            maxWidth: '600px',
            width: '100%',
            marginBottom: '1.5rem',
            overflow: 'auto'
          }}>
            <code style={{ fontSize: '0.85rem', wordBreak: 'break-all' }}>
              {errorInfo}\n\n{stack}
            </code>
          </div>
          <button onClick={() => window.location.reload()} style={{
            padding: '0.75rem 1.5rem',
            background: '#4361ee',
            color: '#fff',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '0.9rem',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            🔄 Reload Application
          </button>
        </div>
      )
    }

    return this.props.children
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
