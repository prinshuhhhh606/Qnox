import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Keyboard } from '@capacitor/keyboard';
import { Network } from '@capacitor/network';
import { PushNotifications } from '@capacitor/push-notifications';

/**
 * Native Capacitor Android lifecycle bridge for QNOX Gym Owner:
 * - Obsidian StatusBar & clean SplashScreen hide
 * - Hardware Back button navigation & double-tap exit on root
 * - Keyboard viewport adjustment + Network connectivity monitoring
 * - Deep link routing (appUrlOpen for /onboard?token=... etc.) & FCM Push Notification listeners
 */
export function useCapacitorBridge(showToast) {
  const navigate = useNavigate();
  const location = useLocation();
  const lastBackPressRef = useRef(0);
  const pathRef = useRef(location.pathname);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    let networkHandle = null;
    const initNetwork = async () => {
      try {
        if (Capacitor.isNativePlatform()) {
          const status = await Network.getStatus();
          setIsOnline(Boolean(status.connected));
          networkHandle = await Network.addListener('networkStatusChange', (next) => {
            setIsOnline(Boolean(next.connected));
          });
        }
      } catch {
        // Fallback to browser events below
      }
    };
    initNetwork();

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      networkHandle?.remove?.();
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let backListenerHandle = null;
    let urlListenerHandle = null;
    let fcmRegHandle = null;
    let fcmRecvHandle = null;
    let fcmActionHandle = null;

    const initNativeUi = async () => {
      try {
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: '#050505' });
        await StatusBar.setOverlaysWebView({ overlay: false });
      } catch (err) {
        console.warn('[QNOX Owner StatusBar]:', err?.message || err);
      }

      try {
        await Keyboard.setScroll({ isDisabled: false });
      } catch {
        // Optional on older Android WebViews
      }

      try {
        await SplashScreen.hide();
      } catch (err) {
        console.warn('[QNOX Owner SplashScreen]:', err?.message || err);
      }

      if (import.meta.env.VITE_ENABLE_FCM === 'true') {
        try {
          let perm = await PushNotifications.checkPermissions();
          if (perm.receive === 'prompt') {
            perm = await PushNotifications.requestPermissions();
          }
          if (perm.receive === 'granted') {
            fcmRegHandle = await PushNotifications.addListener('registration', (token) => {
              if (token?.value) {
                localStorage.setItem('qnox_fcm_token', token.value);
              }
            });
            fcmRecvHandle = await PushNotifications.addListener('pushNotificationReceived', (notif) => {
              showToast?.({
                type: 'info',
                title: notif?.title || 'Partner Alert',
                message: notif?.body || 'New gym branch or billing update received.',
              });
            });
            fcmActionHandle = await PushNotifications.addListener('pushNotificationActionPerformed', () => {
              navigate('/gym-owner');
            });
            await PushNotifications.register();
          }
        } catch (err) {
          console.warn('[QNOX Owner Push]: FCM skipped until google-services.json is configured:', err?.message);
        }
      }
    };

    initNativeUi();

    CapApp.addListener('appUrlOpen', ({ url }) => {
      try {
        const parsed = new URL(url);
        const target = `${parsed.pathname || '/'}${parsed.search || ''}`;
        navigate(target || '/');
      } catch {
        // Ignore malformed deep link
      }
    }).then((handle) => {
      urlListenerHandle = handle;
    });

    CapApp.addListener('backButton', ({ canGoBack }) => {
      const currentPath = pathRef.current;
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
        showToast?.({
          type: 'info',
          message: 'Press back again to exit QNOX Gym Owner.',
        });
      }
    }).then((handle) => {
      backListenerHandle = handle;
    });

    return () => {
      backListenerHandle?.remove?.();
      urlListenerHandle?.remove?.();
      fcmRegHandle?.remove?.();
      fcmRecvHandle?.remove?.();
      fcmActionHandle?.remove?.();
    };
  }, [navigate, showToast]);

  return { isOnline };
}

export default useCapacitorBridge;
