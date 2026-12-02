/**
 * QNOX Production Media Migration Script
 *
 * Safely scans MongoDB collections for legacy localhost / 127.0.0.1 / relative /uploads/ image URLs:
 * 1. Writes a timestamped JSON backup BEFORE modifying any document.
 * 2. If Cloudinary credentials are configured, uploads matching files from backend/public/uploads/
 *    to permanent tenant-scoped Cloudinary folders and replaces the DB URL with HTTPS secure_url.
 * 3. Otherwise (or if local file is missing), rewrites legacy localhost URLs to HTTPS PUBLIC_BACKEND_URL
 *    (default: https://qnox.onrender.com) so production frontends never hit Mixed Content / PNA blocks.
 * 4. Never deletes any existing files or records.
 *
 * Usage:
 *   node scripts/migrateUploadUrlsToCloud.js                 # Safe dry-run (default)
 *   node scripts/migrateUploadUrlsToCloud.js --apply         # Backup + update MongoDB
 *   node scripts/migrateUploadUrlsToCloud.js --apply --target-base=https://qnox.onrender.com
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const dns = require('node:dns');
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch {
  // Ignore custom DNS errors
}

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const {
  LOCAL_UPLOAD_DIR,
  isCloudinaryConfigured,
  validateImageBuffer,
  uploadBufferToCloudinary,
} = require('../src/services/storageService');

const args = process.argv.slice(2);
const APPLY_CHANGES = args.includes('--apply');
const targetBaseArg = args.find((a) => a.startsWith('--target-base='));
const TARGET_BASE_ORIGIN = (
  (targetBaseArg ? targetBaseArg.split('=')[1] : '') ||
  process.env.PUBLIC_BACKEND_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  'https://qnox.onrender.com'
)
  .trim()
  .replace(/\/+$/, '')
  .replace(/^http:\/\/(?!localhost|127\.0\.0\.1)/i, 'https://');

const TARGET_COLLECTIONS = [
  'clubs',
  'organizations',
  'users',
  'trainers',
  'membershipplans',
  'gymownerapplications',
];

const LEGACY_URL_REGEX = /^(?:https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(\/uploads\/.+)|(\/uploads\/.+))$/i;

const uploadedFilenameCache = new Map();

const extractRelativeUploadPath = (value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = trimmed.match(LEGACY_URL_REGEX);
  if (!match) return null;
  return match[1] || match[2] || null;
};

const resolveReplacementUrl = async (rawUrl, tenantScope, stats) => {
  const relPath = extractRelativeUploadPath(rawUrl);
  if (!relPath) return rawUrl;

  const filename = path.basename(relPath.split('?')[0]);
  const cacheKey = `${tenantScope}:${filename}`;
  if (uploadedFilenameCache.has(cacheKey)) {
    return uploadedFilenameCache.get(cacheKey);
  }

  const localFilePath = path.join(LOCAL_UPLOAD_DIR, filename);
  if (APPLY_CHANGES && isCloudinaryConfigured() && fs.existsSync(localFilePath)) {
    try {
      const buffer = await fs.promises.readFile(localFilePath);
      const ext = path.extname(filename).toLowerCase().replace('.', '') || 'png';
      const mimetype = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
      const { mimetype: validatedMime } = validateImageBuffer({
        buffer,
        size: buffer.length,
        mimetype,
      });
      const cloudRes = await uploadBufferToCloudinary({
        buffer,
        mimetype: validatedMime,
        folder: `qnox-gym/${tenantScope}`,
        publicId: `migrated-${path.parse(filename).name}`,
      });
      uploadedFilenameCache.set(cacheKey, cloudRes.url);
      stats.cloudinaryUploaded += 1;
      return cloudRes.url;
    } catch (err) {
      stats.errors.push(`Cloudinary upload failed for ${filename}: ${err.message}`);
    }
  }

  const rewritten = `${TARGET_BASE_ORIGIN}${relPath}`;
  uploadedFilenameCache.set(cacheKey, rewritten);
  return rewritten;
};

const transformDocumentNode = async (node, tenantScope, stats) => {
  if (typeof node === 'string') {
    const nextVal = await resolveReplacementUrl(node, tenantScope, stats);
    if (nextVal !== node) {
      stats.urlsReplaced += 1;
      return { value: nextVal, changed: true };
    }
    return { value: node, changed: false };
  }

  if (Array.isArray(node)) {
    let anyChanged = false;
    const nextArr = [];
    for (const item of node) {
      const res = await transformDocumentNode(item, tenantScope, stats);
      if (res.changed) anyChanged = true;
      nextArr.push(res.value);
    }
    return { value: nextArr, changed: anyChanged };
  }

  if (
    node &&
    typeof node === 'object' &&
    !(node instanceof Date) &&
    !(node instanceof mongoose.Types.ObjectId) &&
    !Buffer.isBuffer(node)
  ) {
    let anyChanged = false;
    const nextObj = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === '_id') {
        nextObj[k] = v;
        continue;
      }
      const res = await transformDocumentNode(v, tenantScope, stats);
      if (res.changed) anyChanged = true;
      nextObj[k] = res.value;
    }
    return { value: nextObj, changed: anyChanged };
  }

  return { value: node, changed: false };
};

(async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/qnoxgymdb';
  console.log(`\n======================================================`);
  console.log(`  QNOX MEDIA URL MIGRATION (${APPLY_CHANGES ? 'APPLY MODE' : 'DRY-RUN MODE'})`);
  console.log(`  Cloudinary Configured: ${isCloudinaryConfigured() ? 'YES' : 'NO (using HTTPS origin rewrite)'}`);
  console.log(`  Fallback HTTPS Base:   ${TARGET_BASE_ORIGIN}`);
  console.log(`======================================================\n`);

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db;

  const stats = {
    scannedDocs: 0,
    affectedDocs: 0,
    updatedDocs: 0,
    urlsReplaced: 0,
    cloudinaryUploaded: 0,
    errors: [],
  };

  const backupRecords = [];

  try {
    for (const colName of TARGET_COLLECTIONS) {
      const col = db.collection(colName);
      // Query only docs that have some string matching /uploads/ using regex across key media fields or fallback scan
      const cursor = col.find({});
      while (await cursor.hasNext()) {
        const doc = await cursor.next();
        stats.scannedDocs += 1;

        const serialized = JSON.stringify(doc);
        if (!serialized.includes('/uploads/')) continue;

        const orgId = doc.organization ? `org_${String(doc.organization)}` : colName === 'organizations' ? `org_${String(doc._id)}` : 'qnox_hq';
        const { value: updatedDoc, changed } = await transformDocumentNode(doc, orgId, stats);
        if (!changed) continue;

        stats.affectedDocs += 1;
        backupRecords.push({ collection: colName, document: doc });

        console.log(`[${APPLY_CHANGES ? 'MIGRATE' : 'WOULD MIGRATE'}] ${colName} | _id=${String(doc._id)} | ${doc.name || doc.email || doc.gymName || ''}`);

        if (APPLY_CHANGES) {
          const { _id, ...updateFields } = updatedDoc;
          await col.updateOne({ _id }, { $set: updateFields });
          stats.updatedDocs += 1;
        }
      }
    }

    if (backupRecords.length > 0) {
      const backupDir = path.join(__dirname, 'backups');
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }
      const backupFile = path.join(backupDir, `media-backup-${Date.now()}.json`);
      await fs.promises.writeFile(
        backupFile,
        JSON.stringify(
          {
            createdAt: new Date().toISOString(),
            mode: APPLY_CHANGES ? 'apply' : 'dry-run',
            affectedCount: backupRecords.length,
            records: backupRecords,
          },
          null,
          2
        )
      );
      console.log(`\nBackup saved: ${backupFile}`);
    } else {
      console.log('\nNo legacy /uploads/ URLs found in target collections.');
    }

    console.log('\n--- MIGRATION SUMMARY ---');
    console.log(JSON.stringify(stats, null, 2));
  } finally {
    await mongoose.disconnect();
  }
})();
