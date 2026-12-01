const RESERVED_SUBDOMAINS = new Set([
  'www',
  'qnox',
  'owner',
  'admin',
  'trainer',
  'api',
  'app',
  'portal',
  'localhost',
  '127',
]);

/**
 * Detects tenant gym subdomain from hostname (e.g., ironhouse.qnox.com or ironhouse.localhost).
 * Returns the subdomain slug or null on root/platform domains.
 */
export const getTenantSubdomain = () => {
  if (typeof window === 'undefined') return null;
  const host = window.location.hostname.toLowerCase();
  const parts = host.split('.');
  if (parts.length < 2) return null;

  const first = parts[0];
  if (/^\d+$/.test(first) || RESERVED_SUBDOMAINS.has(first)) {
    return null;
  }

  // ironhouse.localhost
  if (parts.length === 2 && parts[1] === 'localhost') {
    return first;
  }

  // Custom wildcard domain e.g. ironhouse.qnox.com (exclude platform base domains like qnox.vercel.app)
  if (parts.length >= 3) {
    if (host.endsWith('.vercel.app') || host.endsWith('.onrender.com')) {
      return null;
    }
    return first;
  }

  return null;
};

export const getOwnerPortalUrl = () => {
  if (import.meta.env.VITE_OWNER_APP_URL) {
    return import.meta.env.VITE_OWNER_APP_URL.replace(/\/+$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://localhost:3003';
  }
  // In production when VITE_OWNER_APP_URL is not configured, use embedded /gym-owner routes instead of unresolvable owner.qnox.com
  return null;
};

/**
 * Safely navigates to standalone Owner Panel (when VITE_OWNER_APP_URL or local port 3003 is reachable),
 * otherwise navigates directly to embedded /gym-owner/* routes without triggering DNS errors.
 */
export const navigateToOwnerPortal = async ({
  targetPath = '/',
  ssoToken = '',
  fallbackNavigate = null,
  fallbackPath = '/gym-owner',
} = {}) => {
  const base = getOwnerPortalUrl();
  if (!base) {
    if (typeof fallbackNavigate === 'function') {
      fallbackNavigate(fallbackPath);
    } else {
      window.location.href = fallbackPath;
    }
    return;
  }

  const hash = ssoToken ? `#sso_token=${encodeURIComponent(ssoToken)}` : '';
  const fullUrl = `${base}${targetPath}${hash}`;

  if (import.meta.env.VITE_OWNER_APP_URL) {
    window.location.href = fullUrl;
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 500);
    await fetch(base, { mode: 'no-cors', signal: controller.signal });
    clearTimeout(timer);
    window.location.href = fullUrl;
  } catch {
    if (typeof fallbackNavigate === 'function') {
      fallbackNavigate(fallbackPath);
    } else {
      window.location.href = fallbackPath;
    }
  }
};

export default getTenantSubdomain;
