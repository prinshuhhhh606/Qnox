const multer = require('multer');
const path = require('path');
const { MAX_IMAGE_BYTES } = require('../services/storageService');

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ALLOWED_MIME_TYPES.includes(file.mimetype) && (!ext || ALLOWED_EXTENSIONS.includes(ext))) {
    cb(null, true);
  } else {
    const err = new Error('Only JPEG, PNG, and WebP images are permitted for uploads.');
    err.statusCode = 400;
    cb(err, false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_BYTES },
  fileFilter,
});

module.exports = upload;
