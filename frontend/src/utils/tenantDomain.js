const RESERVED_SUBDOMAINS = new Set([
  'www',
  'qnox',
  'qnoxgym',
  'owner',
  'admin',
  'trainer',
  'api',
  'app',
  'portal',
  'localhost',
  '127',
]);

const PLATFORM_ROOT_DOMAINS = new Set([
  'qnox.com',
  'qnoxgym.com',
  'qnox.vercel.app',
]);

export const isLocalHostname = (hostname = '') => {
  const host = String(hostname || '').toLowerCase().trim();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.127.0.0.1')
  );
};

/**
 * Pure hostname resolver supporting:
 * - Local dev root (localhost, 127.0.0.1 -> null)
 * - Local subdomains (ironhouse.localhost -> 'ironhouse')
 * - Production platform domains (qnox.vercel.app, *.vercel.app, *.onrender.com -> null)
 * - Gym subdomains (ironhouse.qnox.com -> 'ironhouse')
 * - Custom gym domains (ironhousegym.com, www.ironhousegym.com -> 'ironhousegym.com')
 */
export const resolveTenantSubdomainFromHost = (hostname = '') => {
  try {
    const host = String(hostname || '').toLowerCase().trim().split(':')[0];
    if (!host) return null;

    const parts = host.split('.').filter(Boolean);
    if (parts.length < 2) return null;

    // Platform deployment domains never map to a tenant unless path-routed
    if (host.endsWith('.vercel.app') || host.endsWith('.onrender.com')) {
      return null;
    }

    // Localhost subdomain (e.g., ironhouse.localhost)
    if (parts[parts.length - 1] === 'localhost') {
      const sub = parts[0];
      return sub && !RESERVED_SUBDOMAINS.has(sub) && !/^\d+$/.test(sub) ? sub : null;
    }

    // Plain IPv4 hostnames (e.g., 127.0.0.1)
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
      return null;
    }

    const withoutWww = host.startsWith('www.') ? host.slice(4) : host;
    if (PLATFORM_ROOT_DOMAINS.has(withoutWww)) {
      return null;
    }

    // Subdomain under qnox.com / qnoxgym.com (e.g., ironhouse.qnox.com -> ironhouse)
    const cleanParts = withoutWww.split('.').filter(Boolean);
    if (cleanParts.length >= 3 && (withoutWww.endsWith('.qnox.com') || withoutWww.endsWith('.qnoxgym.com'))) {
      const sub = cleanParts[0];
      return RESERVED_SUBDOMAINS.has(sub) ? null : sub;
    }

    // Custom domain (e.g., ironhousegym.com or gym.ironhouse.in)
    return withoutWww || null;
  } catch {
    return null;
  }
};

/**
 * Detects tenant gym subdomain or custom domain from browser hostname.
 * Returns the subdomain slug / custom domain or null on root platform domains.
 */
export const getTenantSubdomain = () => {
  if (typeof window === 'undefined') return null;
  return resolveTenantSubdomainFromHost(window.location.hostname);
};

/**
 * Returns standalone Owner Portal base URL ONLY when explicitly configured via VITE_OWNER_APP_URL.
 * Avoids probing unstarted localhost:3003 or unresolvable external domains, preventing ERR_CONNECTION_REFUSED.
 */
export const getOwnerPortalUrl = () => {
  try {
    const configured = import.meta.env.VITE_OWNER_APP_URL;
    if (configured && String(configured).trim()) {
      return String(configured).trim().replace(/\/+$/, '');
    }
  } catch {
    // Graceful fallback if import.meta.env unavailable
  }
  return null;
};

/**
 * Safely navigates to standalone Owner Panel ONLY when explicitly configured via VITE_OWNER_APP_URL,
 * otherwise navigates directly within the unified app (/gym-owner/*) without firing failing localhost:3003 probes.
 */
export const navigateToOwnerPortal = async ({
  targetPath = '/',
  ssoToken = '',
  fallbackNavigate = null,
  fallbackPath = '/gym-owner',
} = {}) => {
  try {
    const base = getOwnerPortalUrl();
    if (!base) {
      if (typeof fallbackNavigate === 'function') {
        fallbackNavigate(fallbackPath);
      } else if (typeof window !== 'undefined') {
        window.location.assign(fallbackPath);
      }
      return;
    }

    const hash = ssoToken ? `#sso_token=${encodeURIComponent(ssoToken)}` : '';
    const fullUrl = `${base}${targetPath}${hash}`;
    if (typeof window !== 'undefined') {
      window.location.assign(fullUrl);
    }
  } catch (err) {
    console.warn('[TenantDomain] Safe navigation fallback triggered:', err?.message || err);
    if (typeof fallbackNavigate === 'function') {
      fallbackNavigate(fallbackPath);
    }
  }
};

export default getTenantSubdomain;
