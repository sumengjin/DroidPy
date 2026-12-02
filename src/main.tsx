import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

type StartupBoundaryState = { error: string | null };

/**
 * Never leave Android users staring at the 3D canvas when a React subtree
 * throws during its first render. Keep a visible recovery surface and log the
 * full component stack for native WebView diagnostics.
 */
class AppStartupBoundary extends Component<{ children: ReactNode }, StartupBoundaryState> {
  state: StartupBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): StartupBoundaryState {
    return { error: error?.message || 'Unknown startup rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[DroidPy startup render error]', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main
          role="alert"
          style={{
            position: 'relative',
            zIndex: 20,
            display: 'flex',
            minHeight: '100%',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 16,
            padding: 24,
            color: '#3B1626',
            background: 'rgba(255, 247, 249, 0.94)',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 22 }}>DroidPy 無法完成啟動</h1>
          <p style={{ margin: 0, lineHeight: 1.6 }}>
            主介面載入時發生錯誤。診斷資訊已寫入應用程式日誌，重新載入可以再次嘗試。
          </p>
          <pre
            style={{
              margin: 0,
              padding: 12,
              borderRadius: 12,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              background: 'rgba(59, 22, 38, 0.08)',
              fontSize: 12,
            }}
          >
            {this.state.error}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              minHeight: 48,
              border: 0,
              borderRadius: 12,
              padding: '0 18px',
              color: '#FFFFFF',
              background: '#BE185D',
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            重新載入 DroidPy
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (!root) {
  throw new Error('DroidPy startup failed: #root mount element is missing');
}

createRoot(root).render(
  <AppStartupBoundary>
    <App />
  </AppStartupBoundary>
);
