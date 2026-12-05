import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

/**
 * Native Capacitor Android lifecycle bridge:
 * - Configures dark obsidian StatusBar & hides native SplashScreen cleanly
 * - Handles Android hardware Back button (navigate back through routes, double-tap to exit on root)
 */
export function useCapacitorBridge(showToast) {
  const navigate = useNavigate();
  const location = useLocation();
  const lastBackPressRef = useRef(0);
  const pathRef = useRef(location.pathname);

  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let backListenerHandle = null;

    const initNativeUi = async () => {
      try {
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: '#050505' });
        await StatusBar.setOverlaysWebView({ overlay: false });
      } catch (err) {
        console.warn('[Capacitor StatusBar notice]:', err?.message || err);
      }

      try {
        await SplashScreen.hide();
      } catch (err) {
        console.warn('[Capacitor SplashScreen notice]:', err?.message || err);
      }
    };

    initNativeUi();

    CapApp.addListener('backButton', ({ canGoBack }) => {
      const currentPath = pathRef.current;

      // Navigate back through in-app history when possible or when not on home route
      if (canGoBack && currentPath !== '/' && currentPath !== '') {
        navigate(-1);
        return;
      }

      if (currentPath !== '/' && currentPath !== '') {
        navigate('/', { replace: true });
        return;
      }

      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        CapApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        if (typeof showToast === 'function') {
          showToast({
            type: 'info',
            message: 'Press back again to exit QNOX Gym.',
          });
        }
      }
    }).then((handle) => {
      backListenerHandle = handle;
    });

    return () => {
      if (backListenerHandle && typeof backListenerHandle.remove === 'function') {
        backListenerHandle.remove();
      }
    };
  }, [navigate, showToast]);
}

export default useCapacitorBridge;
