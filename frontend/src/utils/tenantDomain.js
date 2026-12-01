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

export default getTenantSubdomain;
