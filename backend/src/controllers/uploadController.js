const { uploadImageToStorage } = require('../services/storageService');

exports.uploadSingleImage = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No image file uploaded or file rejected by format rules.',
      });
    }

    const result = await uploadImageToStorage({
      file: req.file,
      user: req.user,
      req,
    });

    return res.status(200).json({
      success: true,
      message:
        result.storageProvider === 'cloudinary'
          ? 'Image uploaded securely to permanent cloud storage.'
          : 'Image uploaded successfully.',
      data: result,
    });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: err.message || 'Image upload failed.',
    });
  }
};
