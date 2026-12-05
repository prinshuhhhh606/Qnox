import { Capacitor } from '@capacitor/core';
import APP_CONFIG from '../config/appConfig';

export const DEFAULT_GYM_HERO_FALLBACK =
  'https://images.unsplash.com/photo-1540497077202-7c8a3999166f?auto=format&fit=crop&w=1600&q=80';

export const getBackendMediaOrigin = () => {
  const isLocalHostPage =
    !Capacitor.isNativePlatform() &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.localhost') ||
      window.location.hostname.endsWith('.127.0.0.1'));

  if (import.meta.env.DEV && !isLocalHostPage) {
    return '';
  }
  const apiBase = String(APP_CONFIG?.API_BASE_URL || '').replace(/\/+$/, '');
  const origin = apiBase.replace(/\/api$/i, '');

  if (
    (Capacitor.isNativePlatform() || (typeof window !== 'undefined' && window.location.protocol === 'https:')) &&
    (origin.includes('127.0.0.1') || origin.includes('localhost'))
  ) {
    return 'https://qnox.onrender.com';
  }

  return origin || 'https://qnox.onrender.com';
};

/**
 * Safely resolve any image URL returned by backend or entered by user.
 * Never allows insecure http://127.0.0.1 or http://localhost upload URLs on HTTPS pages or Capacitor APK.
 */
export const resolveMediaUrl = (rawUrl, fallback = '') => {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  const backendOrigin = getBackendMediaOrigin();
  const isHttpsOrNative =
    Capacitor.isNativePlatform() || (typeof window !== 'undefined' && window.location.protocol === 'https:');
  const isLocalHostPage =
    !Capacitor.isNativePlatform() &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.localhost'));

  // Normalize http(s)://127.0.0.1:PORT/uploads/... or http(s)://localhost:PORT/uploads/...
  const localUploadMatch = trimmed.match(/^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(\/uploads\/.+)$/i);
  if (localUploadMatch) {
    if (isHttpsOrNative || !isLocalHostPage) {
      return `${backendOrigin}${localUploadMatch[1]}`;
    }
    return trimmed;
  }

  // Normalize relative /uploads/... path
  if (/^\/uploads\/.+/i.test(trimmed)) {
    return `${backendOrigin}${trimmed}`;
  }

  // Upgrade non-local insecure HTTP URLs on HTTPS pages / native APK
  if (isHttpsOrNative && trimmed.startsWith('http://') && !trimmed.includes('localhost') && !trimmed.includes('127.0.0.1')) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }

  return trimmed;
};

export const handleMediaError = (e, fallback = '') => {
  const img = e?.currentTarget;
  if (!img) return;
  if (fallback && img.dataset.fallbackApplied !== '1') {
    img.dataset.fallbackApplied = '1';
    img.src = fallback;
  } else {
    img.style.display = 'none';
  }
};
