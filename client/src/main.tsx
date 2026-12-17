import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import { store } from './store'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx'
import { AuthProvider } from './context/AuthContext.tsx'
import { initPwaInstallAndServiceWorker } from './services/pwaReminderService'
import { installErrorReporter } from './services/errorReporter'
import { startSrsSync } from './services/srs/srsSyncService'

// Khai báo font nặng (~500 khối @font-face): nạp riêng để không chặn lần vẽ đầu
void import('./fonts');

// Register lightweight PWA install/reminder service worker (non-blocking).
// PDF font (MPLUS1p-Regular.ttf, ~1.7MB) loads on demand when entering /pdf.
installErrorReporter();
initPwaInstallAndServiceWorker();
startSrsSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <ErrorBoundary>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ErrorBoundary>
    </Provider>
  </StrictMode>,
)
