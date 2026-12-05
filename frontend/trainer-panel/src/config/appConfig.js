import { Capacitor } from '@capacitor/core';

/**
 * Global Application Configuration - QNOX Trainer App
 */
const resolveApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.replace(/\/+$/, '');
  }
  if (Capacitor.isNativePlatform() && import.meta.env.DEV) {
    return '/api';
  }
  if (
    !Capacitor.isNativePlatform() &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.localhost'))
  ) {
    return 'http://127.0.0.1:5000/api';
  }
  if (import.meta.env.DEV) {
    return '/api';
  }
  return 'https://qnox.onrender.com/api';
};

const resolveVisitorAppUrl = () => {
  if (import.meta.env.VITE_VISITOR_APP_URL) {
    return import.meta.env.VITE_VISITOR_APP_URL.replace(/\/+$/, '');
  }
  if (
    !Capacitor.isNativePlatform() &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.localhost'))
  ) {
    return 'http://localhost:3000';
  }
  return 'https://qnox.vercel.app';
};

export const APP_CONFIG = {
  APP_NAME: 'QNOX TRAINER',
  TAGLINE: 'Accredited Master Coach & Performance Command Suite',
  API_BASE_URL: resolveApiBaseUrl(),
  VISITOR_APP_URL: resolveVisitorAppUrl(),
  DEFAULT_CURRENCY: 'INR',
  DEFAULT_LOCALE: 'en-IN',
  STORAGE_KEYS: {
    AUTH_TOKEN: 'qnox_auth_token',
    USER: 'qnox_user',
    VIEW_MODE: 'qnox_view_mode',
  },
  ROLES: {
    ADMIN: 'Admin',
    SUPER_ADMIN: 'Super Admin',
    TRAINER: 'Trainer',
    MEMBER: 'Member',
  },
};

export default APP_CONFIG;
