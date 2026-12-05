import React, { Component } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import AppRoutes from './routes/AppRoutes';
import { useCapacitorBridge } from './utils/capacitorBridge';
import './styles/index.css';

class PanelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050505] text-[#e5e5e5] flex flex-col items-center justify-center p-6 text-center">
          <p className="text-[11px] font-mono tracking-[0.25em] uppercase text-[#c5a880] mb-2">
            QNOX SUPER ADMIN RECOVERY
          </p>
          <h1 className="font-serif text-2xl text-white mb-3">Screen Interrupted</h1>
          <p className="text-xs text-neutral-400 max-w-md mb-6 break-words">{this.state.message}</p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#c5a880] text-black text-xs font-semibold uppercase tracking-widest"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.clear();
                sessionStorage.clear();
                window.location.href = '/';
              }}
              className="px-5 py-2.5 border border-white/20 text-white text-xs uppercase tracking-widest"
            >
              Reset Session
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function NativeShell() {
  const { showToast } = useNotifications();
  const { isOnline } = useCapacitorBridge(showToast);

  return (
    <>
      {!isOnline && (
        <div className="bg-amber-950/95 border-b border-amber-500/40 px-4 py-2 text-center text-[11px] font-mono text-amber-200 sticky top-0 z-50">
          OFFLINE MODE: No active internet connection. Reconnect to sync QNOX Super Admin.
        </div>
      )}
      <AppRoutes />
    </>
  );
}

export default function App() {
  return (
    <PanelErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <NotificationProvider>
            <NativeShell />
          </NotificationProvider>
        </AuthProvider>
      </BrowserRouter>
    </PanelErrorBoundary>
  );
}
