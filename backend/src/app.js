const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const errorHandler = require('./middlewares/errorHandler');
const { getDBStatus } = require('./config/db');
const { apiLimiter } = require('./middlewares/rateLimiter');
const { sanitizeMediaUrlsInJsonString, shouldNormalizeMediaUrls } = require('./services/storageService');

// Route imports
const authRoutes = require('./routes/authRoutes');
const membershipPlanRoutes = require('./routes/membershipPlanRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const trainerRoutes = require('./routes/trainerRoutes');
const clubRoutes = require('./routes/clubRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const inquiryRoutes = require('./routes/inquiryRoutes');
const newsletterRoutes = require('./routes/newsletterRoutes');
const adminRoutes = require('./routes/adminRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const membershipRoutes = require('./routes/membershipRoutes');
const trainerDashboardRoutes = require('./routes/trainerDashboardRoutes');
const trainerApplicationRoutes = require('./routes/trainerApplicationRoutes');
const userWorkoutRoutes = require('./routes/userWorkoutRoutes');
const saasRoutes = require('./routes/saasRoutes');
const allAccessRoutes = require('./routes/allAccessRoutes');

const app = express();

// Trust reverse proxy on Render / Cloudflare / Vercel for rate-limiting & IP resolution
app.set('trust proxy', 1);

// Security Headers with Helmet
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginEmbedderPolicy: false,
}));

// Robust Production CORS Configuration for Vercel, Custom Domains & Localhost
const configuredEnvOrigins = [
  process.env.FRONTEND_URL,
  process.env.CLIENT_URL,
  process.env.OWNER_APP_URL,
  process.env.ADMIN_APP_URL,
  process.env.TRAINER_APP_URL,
  process.env.CUSTOMER_APP_URL,
  ...(process.env.CORS_ALLOWED_ORIGINS ? process.env.CORS_ALLOWED_ORIGINS.split(',') : []),
]
  .map((o) => String(o || '').trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    'https://qnox.vercel.app',
    'https://owner.qnox.com',
    'https://owner.qnoxgym.com',
    'https://qnox.onrender.com',
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    'ionic://localhost',
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost:3002',
    'http://localhost:3003',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:3001',
    'http://127.0.0.1:3002',
    'http://127.0.0.1:3003',
    'http://127.0.0.1:5173',
    ...configuredEnvOrigins,
  ])
);

const isOriginPermitted = (origin) => {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  try {
    const { hostname, protocol } = new URL(origin);
    if (!['https:', 'http:', 'capacitor:', 'ionic:'].includes(protocol)) return false;
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.vercel.app') ||
      hostname.endsWith('.onrender.com') ||
      hostname.endsWith('.qnox.com') ||
      hostname.endsWith('.qnoxgym.com')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return process.env.NODE_ENV !== 'production';
};

app.use(cors({
  origin: (origin, callback) => {
    if (isOriginPermitted(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} is not allowed by QNOX CORS policy.`));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
  credentials: true,
  maxAge: 86400,
}));

// Preflight handler
app.options('*', cors());

// Body Parsers (preserve rawBody buffer for Razorpay webhook cryptographic signature verification)
app.use(express.json({
  limit: '10mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Normalize legacy localhost/127.0.0.1 upload URLs in JSON API responses for non-local/production callers
app.use((req, res, next) => {
  if (!shouldNormalizeMediaUrls(req)) return next();
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    try {
      const serialized = JSON.stringify(body);
      const sanitized = sanitizeMediaUrlsInJsonString(serialized, req);
      if (sanitized !== serialized) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.send(sanitized);
      }
    } catch {
      // Fallback to standard res.json if serialization fails
    }
    return originalJson(body);
  };
  return next();
});

// Static file serving for uploaded media with cross-origin asset headers
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    next();
  },
  express.static(path.join(__dirname, '../public/uploads'), { maxAge: '7d' })
);

// Logging
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Rate Limiter
app.use('/api', apiLimiter);

// API Index & Health check
app.get('/api', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'ONLINE',
    service: 'QNOX GYM Luxury Sanctuary Core API',
    version: '2.0.0',
    database: getDBStatus(),
    endpoints: {
      health: '/api/health',
      auth: '/api/auth',
      saas: '/api/saas',
      clubs: '/api/clubs',
      membershipPlans: '/api/membership-plans',
      memberships: '/api/memberships',
      payments: '/api/payments',
      bookings: '/api/bookings',
      trainers: '/api/trainers',
      schedule: '/api/schedule',
      inquiries: '/api/inquiries',
      newsletter: '/api/newsletter',
      admin: '/api/admin',
      allAccess: '/api/all-access',
      upload: '/api/upload',
    },
  });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ONLINE',
    service: 'QNOX GYM Luxury Sanctuary Core API',
    timestamp: new Date().toISOString(),
    database: getDBStatus(),
    version: '2.0.0',
    environment: process.env.NODE_ENV || 'development',
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/membership-plans', membershipPlanRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/trainers', trainerRoutes);
app.use('/api/clubs', clubRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/inquiries', inquiryRoutes);
app.use('/api/newsletter', newsletterRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/memberships', membershipRoutes);
app.use(['/api/trainer-portal', '/api/trainer-port', '/api/bookingsal'], trainerDashboardRoutes);
app.use('/api/trainer', trainerApplicationRoutes);
app.use('/api/workouts', userWorkoutRoutes);
app.use('/api/saas', saasRoutes);
app.use('/api/all-access', allAccessRoutes);

// Root greeting
app.get('/', (req, res) => {
  res.json({
    brand: 'QNOX GYM',
    tagline: 'Where Human Performance Meets Pure Architectural Luxury',
    philosophy: 'Training For Life',
    apiDocumentation: {
      health: '/api/health',
      auth: '/api/auth',
      membershipPlans: '/api/membership-plans',
      payments: '/api/payments',
      bookings: '/api/bookings',
      trainers: '/api/trainers',
      clubs: '/api/clubs',
      schedule: '/api/schedule',
      inquiries: '/api/inquiries',
      newsletter: '/api/newsletter',
      admin: '/api/admin',
      upload: '/api/upload',
    },
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Resource not found on QNOX API: ${req.originalUrl}`,
  });
});

// Centralized error handler
app.use(errorHandler);

module.exports = app;
