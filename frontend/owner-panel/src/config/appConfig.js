/**
 * QNOX Partner Suite (owner-panel) Application Configuration
 * Connects standalone Gym Owner Portal (e.g. owner.qnox.com)
 * to QNOX Multi-Tenant Backend & Public Visitor Domain.
 */
const getVisitorAppUrl = () => {
  if (import.meta.env.VITE_VISITOR_APP_URL) {
    return import.meta.env.VITE_VISITOR_APP_URL.replace(/\/+$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://localhost:3000';
  }
  return 'https://qnox.vercel.app';
};

export const APP_CONFIG = {
  APP_NAME: 'QNOX PARTNER SUITE',
  TAGLINE: 'Multi-Tenant Partner Gym Command Center',
  API_BASE_URL: import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000/api',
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
