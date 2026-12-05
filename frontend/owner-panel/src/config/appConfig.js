import { Capacitor } from '@capacitor/core';

/**
 * QNOX Partner Suite (owner-panel) Application Configuration
 * Connects standalone Gym Owner App & Web Portal to QNOX Multi-Tenant Backend.
 */
const isLocalHost = () =>
  !Capacitor.isNativePlatform() &&
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.endsWith('.localhost'));

const getVisitorAppUrl = () => {
  if (import.meta.env.VITE_VISITOR_APP_URL) {
    return import.meta.env.VITE_VISITOR_APP_URL.replace(/\/+$/, '');
  }
  if (isLocalHost()) {
    return 'http://localhost:3000';
  }
  return 'https://qnox.vercel.app';
};

const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.replace(/\/+$/, '');
  }
  if (Capacitor.isNativePlatform() && import.meta.env.DEV) {
    return '/api';
  }
  if (isLocalHost()) {
    return 'http://127.0.0.1:5000/api';
  }
  if (import.meta.env.DEV) {
    return '/api';
  }
  return 'https://qnox.onrender.com/api';
};

export const APP_CONFIG = {
  APP_NAME: 'QNOX PARTNER SUITE',
  TAGLINE: 'Multi-Tenant Partner Gym Command Center',
  API_BASE_URL: getApiBaseUrl(),
  VISITOR_APP_URL: getVisitorAppUrl(),
  DEFAULT_CURRENCY: 'INR',
  DEFAULT_LOCALE: 'en-IN',
  STORAGE_KEYS: {
    AUTH_TOKEN: 'qnox_auth_token',
    USER: 'qnox_user_data',
    VIEW_MODE: 'qnox_view_mode',
  },
};

export default APP_CONFIG;
