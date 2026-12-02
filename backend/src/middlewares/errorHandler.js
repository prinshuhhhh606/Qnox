const errorHandler = (err, req, res, next) => {
  console.error(`[QNOX API Error] ${err.stack || err.message}`);

  const statusCode = err.statusCode || (res.statusCode === 200 ? 500 : res.statusCode);
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal Sanctuary Concierge Service Error',
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
};

module.exports = errorHandler;
