import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

const SAVE_KEYS_TO_RESET = [
  'revpar_tycoon_active_run_v6',
  'revpar_tycoon_active_run_v5',
  'revpar_tycoon_active_run_v4',
  'revpar_tycoon_active_run_v3',
  'revpar_tycoon_active_run_v2',
  'revpar_tycoon_meta_v2',
  'revpar_tycoon_meta_v1',
  'revpar_tycoon_hall_of_fame_v2',
] as const;

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep console output concise for WebView / DevTools diagnostics
    console.error('[RevPAR Tycoon] Render error:', error, info.componentStack);
  }

  private handleReload = () => {
    try {
      window.location.reload();
    } catch {
      this.setState({ error: null });
    }
  };

  private handleResetAndReload = () => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        for (const key of SAVE_KEYS_TO_RESET) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access errors in restricted WebViews
    }
    this.handleReload();
  };

  render() {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: '#f5f5f7',
          color: '#1d1d1f',
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Microsoft YaHei', sans-serif",
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '420px',
            background: '#ffffff',
            borderRadius: '22px',
            padding: '24px',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.08), 0 18px 48px rgba(0, 0, 0, 0.12)',
          }}
        >
          <div style={{ fontSize: '18px', fontWeight: 700, marginBottom: '6px' }}>
            页面加载异常 / Display Error
          </div>
          <p
            style={{
              margin: '0 0 14px',
              fontSize: '13px',
              color: '#6e6e73',
              lineHeight: 1.5,
            }}
          >
            游戏界面遇到了意外错误。你可以尝试重新加载，或清除当前对局存档后重新进入。
            <br />
            An unexpected UI error occurred. Reload or reset the active run save to recover.
          </p>
          <pre
            style={{
              margin: '0 0 16px',
              padding: '10px 12px',
              borderRadius: '12px',
              background: '#f5f5f7',
              color: '#ff3b30',
              fontSize: '12px',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: '120px',
              overflowY: 'auto',
            }}
          >
            {error.message || 'Unknown error'}
          </pre>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                flex: '1 1 130px',
                minHeight: '44px',
                border: 0,
                borderRadius: '999px',
                background: '#0071e3',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              重新加载 / Reload
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              style={{
                flex: '1 1 160px',
                minHeight: '44px',
                border: 0,
                borderRadius: '999px',
                background: 'rgba(0, 0, 0, 0.06)',
                color: '#1d1d1f',
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              清除存档并重置 / Reset Save
            </button>
          </div>
        </div>
      </div>
    );
  }
}
