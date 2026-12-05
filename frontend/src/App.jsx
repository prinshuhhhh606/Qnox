import React, { Component, useEffect } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import ScrollToTop from './components/ScrollToTop';
import AppRoutes from './routes/AppRoutes';
import { useCapacitorBridge } from './utils/capacitorBridge';
import { navigateToAdminWebsite } from './utils/tenantDomain';

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error, info) {
    console.error('[QNOX AppErrorBoundary]:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#050505] text-[#e5e5e5] flex flex-col items-center justify-center p-6 text-center">
          <p className="text-[11px] font-mono tracking-[0.25em] uppercase text-[#c5a880] mb-3">
            QNOX SANCTUARY RECOVERY
          </p>
          <h1 className="font-serif text-2xl text-white mb-3">Something interrupted this screen</h1>
          <p className="text-xs text-neutral-400 max-w-md mb-6 break-words">
            {this.state.errorMessage}
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#c5a880] text-black text-xs font-semibold uppercase tracking-widest"
            >
              Reload App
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

function AppInitializer() {
  const { currentUser } = useAuth();
  const { showToast } = useNotifications();
  const navigate = useNavigate();

  useCapacitorBridge(showToast);

  useEffect(() => {
    // Hash & view mode detection for seamless backwards compatibility
    if (window.location.hash === '#admin' || sessionStorage.getItem('qnox_view_mode') === 'admin') {
      if (Capacitor.isNativePlatform()) {
        sessionStorage.removeItem('qnox_view_mode');
        window.location.hash = '';
        navigateToAdminWebsite();
        return;
      }
      if (currentUser && ['Admin', 'Super Admin'].includes(currentUser.role)) {
        navigate('/admin');
      }
    } else if (window.location.hash === '#trainer' || sessionStorage.getItem('qnox_view_mode') === 'trainer') {
      if (currentUser && currentUser.role === 'Trainer') {
        navigate('/trainer');
      }
    }

    window.openAdminLogin = () => {
      if (Capacitor.isNativePlatform()) {
        navigateToAdminWebsite();
        return;
      }
      sessionStorage.setItem('qnox_view_mode', 'admin');
      window.location.hash = '#admin';
      navigate('/admin');
    };

    return () => {
      delete window.openAdminLogin;
    };
  }, [currentUser, navigate]);

  return <AppRoutes />;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <NotificationProvider>
            <ScrollToTop />
            <AppInitializer />
          </NotificationProvider>
        </AuthProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
