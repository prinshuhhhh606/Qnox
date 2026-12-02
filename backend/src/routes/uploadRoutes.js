const express = require('express');
const router = express.Router();
const upload = require('../middlewares/upload');
const { uploadSingleImage } = require('../controllers/uploadController');
const { protect, authorize } = require('../middlewares/auth');
const { isCloudinaryConfigured, isProductionRuntime } = require('../services/storageService');

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'QNOX Media & Image Storage Service',
    storageProvider: isCloudinaryConfigured() ? 'cloudinary' : 'local',
    environment: isProductionRuntime() ? 'production' : 'development',
    usage: 'Send POST request with multipart/form-data containing "image" file (JPEG, PNG, WebP, max 5MB).',
    endpoint: '/api/upload',
  });
});

const handleMulterUpload = (req, res, next) => {
  upload.single('image')(req, res, (err) => {
    if (!err) return next();
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Image exceeds maximum size limit of 5MB.'
        : err.message || 'Invalid image upload request.';
    return res.status(err.statusCode || 400).json({
      success: false,
      message,
    });
  });
};

router.post(
  '/',
  protect,
  authorize('Admin', 'Super Admin', 'Gym Owner', 'Company Admin', 'Trainer', 'Gym Member'),
  handleMulterUpload,
  uploadSingleImage
);

module.exports = router;
