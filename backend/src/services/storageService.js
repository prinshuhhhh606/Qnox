const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const LOCAL_UPLOAD_DIR = path.join(__dirname, '../../public/uploads');
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const isProductionRuntime = () =>
  process.env.NODE_ENV === 'production' ||
  Boolean(process.env.RENDER) ||
  Boolean(process.env.RENDER_EXTERNAL_URL);

const isLocalHostname = (host = '') =>
  /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(String(host || '').trim());

/**
 * Parse Cloudinary credentials from CLOUDINARY_URL or individual env variables.
 */
const getCloudinaryConfig = () => {
  if (process.env.CLOUDINARY_URL) {
    try {
      const parsed = new URL(process.env.CLOUDINARY_URL);
      const cloudName = parsed.hostname;
      const apiKey = decodeURIComponent(parsed.username || '');
      const apiSecret = decodeURIComponent(parsed.password || '');
      if (cloudName && apiKey && apiSecret) {
        return { cloudName, apiKey, apiSecret };
      }
    } catch {
      // Fallback to discrete vars below
    }
  }

  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  return null;
};

const isCloudinaryConfigured = () => Boolean(getCloudinaryConfig());

/**
 * Resolve authoritative public backend origin for static media URLs.
 * Never returns localhost/127.0.0.1 in production or when request came from a non-local domain.
 */
const getPublicBackendOrigin = (req = null) => {
  const explicitOrigin = (process.env.PUBLIC_BACKEND_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (explicitOrigin) {
    if (isProductionRuntime() && explicitOrigin.startsWith('http://') && !explicitOrigin.includes('localhost') && !explicitOrigin.includes('127.0.0.1')) {
      return explicitOrigin.replace(/^http:\/\//i, 'https://');
    }
    return explicitOrigin;
  }

  const reqHost = req?.get?.('x-forwarded-host') || req?.get?.('host') || '';
  if (reqHost && !isLocalHostname(reqHost)) {
    const rawProto = req?.get?.('x-forwarded-proto') || req?.protocol || 'https';
    const proto = isProductionRuntime() ? 'https' : rawProto.split(',')[0].trim();
    return `${proto}://${reqHost}`;
  }

  const reqOrigin = req?.get?.('origin') || '';
  const isNonLocalCaller =
    Boolean(reqOrigin) && !reqOrigin.includes('localhost') && !reqOrigin.includes('127.0.0.1');

  if (isProductionRuntime() || isNonLocalCaller) {
    return 'https://qnox.onrender.com';
  }

  if (reqHost) {
    const proto = (req?.get?.('x-forwarded-proto') || req?.protocol || 'http').split(',')[0].trim();
    return `${proto}://${reqHost}`;
  }

  return `http://127.0.0.1:${process.env.PORT || 5000}`;
};

/**
 * Validate image buffer magic bytes so non-image files cannot bypass extension/MIME checks.
 */
const validateImageBuffer = (file) => {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    const err = new Error('No valid image file buffer received.');
    err.statusCode = 400;
    throw err;
  }
  if (file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
    const err = new Error('Image file exceeds maximum allowed size of 5MB.');
    err.statusCode = 400;
    throw err;
  }

  const ext = MIME_TO_EXT[file.mimetype];
  if (!ext) {
    const err = new Error('Only JPEG, PNG, and WebP images are permitted.');
    err.statusCode = 400;
    throw err;
  }

  const buf = file.buffer;
  const isPng =
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47;
  const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp =
    buf.length >= 12 &&
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP';

  if ((ext === 'png' && !isPng) || (ext === 'jpg' && !isJpeg) || (ext === 'webp' && !isWebp)) {
    // Allow valid JPEG/PNG/WebP cross-match (e.g., .jpg named .png), reject non-images
    if (!isPng && !isJpeg && !isWebp) {
      const err = new Error('File contents do not match a valid JPEG, PNG, or WebP image.');
      err.statusCode = 400;
      throw err;
    }
  }

  const actualExt = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
  return { ext: actualExt, mimetype: `image/${actualExt === 'jpg' ? 'jpeg' : actualExt}` };
};

/**
 * Resolve tenant isolation folder name from authenticated user.
 */
const resolveTenantScope = (user) => {
  if (!user) return 'public';
  if (user.organization) {
    return `org_${String(user.organization).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }
  if (['Super Admin', 'Admin'].includes(user.role)) {
    return 'company_hq';
  }
  if (user._id) {
    return `user_${String(user._id).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }
  return 'tenant_general';
};

/**
 * Upload an image buffer directly to Cloudinary using signed REST API upload.
 */
const uploadBufferToCloudinary = async ({ buffer, mimetype, folder, publicId }) => {
  const cfg = getCloudinaryConfig();
  if (!cfg) {
    throw new Error('Cloudinary credentials are not configured.');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = {
    folder,
    ...(publicId ? { public_id: publicId } : {}),
    timestamp,
  };

  const sortedQuery = Object.keys(paramsToSign)
    .sort()
    .map((k) => `${k}=${paramsToSign[k]}`)
    .join('&');

  const signature = crypto
    .createHash('sha1')
    .update(`${sortedQuery}${cfg.apiSecret}`)
    .digest('hex');

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimetype }), `${publicId || 'upload'}.png`);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  if (publicId) form.append('public_id', publicId);
  form.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`;
  const response = await fetch(endpoint, { method: 'POST', body: form });
  const payload = await response.json();

  if (!response.ok || !payload.secure_url) {
    const msg = payload?.error?.message || `Cloudinary upload failed with status ${response.status}`;
    throw new Error(msg);
  }

  return {
    url: payload.secure_url,
    publicId: payload.public_id,
    width: payload.width,
    height: payload.height,
    bytes: payload.bytes,
    format: payload.format,
  };
};

/**
 * Store uploaded image either in permanent cloud storage (Cloudinary) or local disk (dev only).
 */
const uploadImageToStorage = async ({ file, user, req = null }) => {
  const { ext, mimetype } = validateImageBuffer(file);
  const tenantScope = resolveTenantScope(user);
  const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const filename = `qnox-${tenantScope}-${uniqueSuffix}.${ext}`;

  // 1. Always prefer permanent Cloudinary storage when configured
  if (isCloudinaryConfigured()) {
    const folder = `qnox-gym/${tenantScope}`;
    const publicId = `img-${uniqueSuffix}`;
    const cloudRes = await uploadBufferToCloudinary({
      buffer: file.buffer,
      mimetype,
      folder,
      publicId,
    });

    return {
      filename,
      relativeUrl: cloudRes.url,
      url: cloudRes.url,
      publicId: cloudRes.publicId,
      storageProvider: 'cloudinary',
      tenantScope,
      size: file.size,
      mimetype,
    };
  }

  // 2. Reject local ephemeral writes in production unless explicitly overridden
  const allowEphemeral = process.env.ALLOW_EPHEMERAL_UPLOADS === 'true';
  if (isProductionRuntime() && !allowEphemeral) {
    const err = new Error(
      'Permanent cloud image storage (Cloudinary) is not configured on the production server. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET (or CLOUDINARY_URL).'
    );
    err.statusCode = 503;
    throw err;
  }

  // 3. Development / explicit local storage write
  if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
    fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
  }
  const destPath = path.join(LOCAL_UPLOAD_DIR, filename);
  await fs.promises.writeFile(destPath, file.buffer);

  const relativeUrl = `/uploads/${filename}`;
  const origin = getPublicBackendOrigin(req);
  const fullUrl = `${origin}${relativeUrl}`;

  return {
    filename,
    relativeUrl,
    url: fullUrl,
    publicId: '',
    storageProvider: 'local',
    tenantScope,
    size: file.size,
    mimetype,
  };
};

/**
 * Rewrite legacy localhost / 127.0.0.1 / relative upload URLs to the active public backend origin
 * whenever serving a production or non-local request.
 */
const shouldNormalizeMediaUrls = (req = null) => {
  if (isProductionRuntime()) return true;
  if (process.env.PUBLIC_BACKEND_URL) return true;
  const origin = req?.get?.('origin') || '';
  const host = req?.get?.('host') || '';
  if (origin && !origin.includes('localhost') && !origin.includes('127.0.0.1')) return true;
  if (host && !isLocalHostname(host)) return true;
  return false;
};

const normalizeMediaUrl = (rawUrl, req = null) => {
  if (typeof rawUrl !== 'string' || !rawUrl) return rawUrl;
  const trimmed = rawUrl.trim();

  // Match http(s)://127.0.0.1:PORT/uploads/... or http(s)://localhost:PORT/uploads/...
  const localMatch = trimmed.match(/^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(\/uploads\/.+)$/i);
  if (localMatch) {
    if (shouldNormalizeMediaUrls(req)) {
      return `${getPublicBackendOrigin(req)}${localMatch[1]}`;
    }
    return trimmed;
  }

  // Match relative /uploads/... path
  if (/^\/uploads\/.+/i.test(trimmed)) {
    return `${getPublicBackendOrigin(req)}${trimmed}`;
  }

  // Ensure non-local Render/API HTTP upload URL is upgraded to HTTPS in production
  if (isProductionRuntime() && /^http:\/\/[^/]+\/uploads\/.+/i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }

  return rawUrl;
};

const sanitizeMediaUrlsInJsonString = (jsonStr, req = null) => {
  if (typeof jsonStr !== 'string' || !shouldNormalizeMediaUrls(req)) return jsonStr;
  if (!jsonStr.includes('/uploads/')) return jsonStr;

  const origin = getPublicBackendOrigin(req);
  return jsonStr
    .replace(/https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(\/uploads\/)/gi, `${origin}$1`)
    .replace(/(["'\s,])(\/uploads\/)/gi, `$1${origin}$2`);
};

module.exports = {
  LOCAL_UPLOAD_DIR,
  MAX_IMAGE_BYTES,
  isProductionRuntime,
  isCloudinaryConfigured,
  getCloudinaryConfig,
  getPublicBackendOrigin,
  validateImageBuffer,
  resolveTenantScope,
  uploadBufferToCloudinary,
  uploadImageToStorage,
  shouldNormalizeMediaUrls,
  normalizeMediaUrl,
  sanitizeMediaUrlsInJsonString,
};
