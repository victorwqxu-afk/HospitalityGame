import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import './styles/theme.css';
import './styles/layout.css';
import './styles/stage.css';
import './styles/mobile.css';
import './styles/apple.css';

function mountApp() {
  const win = window as unknown as {
    __REVPAR_MOUNTED__?: boolean;
    __REVPAR_SHOW_BOOT_ERROR__?: (msg: string) => void;
  };
  try {
    const container = document.getElementById('root');
    if (!container) {
      throw new Error('Root container #root missing');
    }
    createRoot(container).render(
      <StrictMode>
        <ErrorBoundary>
          <App layoutMode="mobile" />
        </ErrorBoundary>
      </StrictMode>,
    );
    win.__REVPAR_MOUNTED__ = true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err || 'Mount error');
    if (typeof win.__REVPAR_SHOW_BOOT_ERROR__ === 'function') {
      win.__REVPAR_SHOW_BOOT_ERROR__(message);
    } else {
      console.error('[RevPAR Tycoon] Mount failed:', err);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp, { once: true });
} else {
  mountApp();
}
