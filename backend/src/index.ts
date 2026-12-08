import express from 'express';
import cors from 'cors';
import { config } from './config';
import { DatabaseService } from './services/database.service';
import { FirestoreService } from './services/firestore.service';
import { apiRateLimiter } from './middleware/rate-limit.middleware';
import { authRouter } from './routes/auth.routes';
import { dashboardRouter } from './routes/dashboard.routes';
import { customerRouter } from './routes/customer.routes';
import { productRouter } from './routes/product.routes';
import { enquiryRouter } from './routes/enquiry.routes';
import { orderRouter } from './routes/order.routes';
import { quotationRouter } from './routes/quotation.routes';
import { piRouter } from './routes/pi.routes';
import { documentRouter } from './routes/document.routes';
import { settingsRouter } from './routes/settings.routes';
import { adminRouter } from './routes/admin.routes';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const allowedOrigins = config.corsOrigin
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter((o) => Boolean(o) && o !== '*');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-XSS-Protection', '0');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (req.path.startsWith('/api/')) {
    const cacheableGet =
      req.method === 'GET' &&
      !req.path.startsWith('/api/auth') &&
      !req.path.startsWith('/api/admin') &&
      !req.path.startsWith('/api/documents/view');
    if (cacheableGet) {
      // Allow browser/client ETag validation (304 Not Modified) while preventing stale cross-user caching
      res.setHeader('Cache-Control', 'private, no-cache');
      res.setHeader('Vary', 'Origin, Authorization');
    } else {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    }
  }
  next();
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.trim().replace(/\/+$/, '');
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(new Error('Origin not permitted by CORS policy.'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Minimal unauthenticated liveness probes (no internal endpoint enumeration)
app.get('/', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', apiRateLimiter);

// Mount Routes
app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/customers', customerRouter);
app.use('/api/products', productRouter);
app.use('/api/enquiries', enquiryRouter);
app.use('/api/orders', orderRouter);
app.use('/api/quotations', quotationRouter);
app.use('/api/pi', piRouter);
app.use('/api/documents', documentRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/admin', adminRouter);

// Global Error Handler (never leak raw stack or internal DB details on 500s)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  console.error('[SERVER ERROR]:', err);
  res.status(status).json({
    error: status >= 500 ? 'Internal Server Error' : err.message || 'Request rejected',
  });
});

// Initialize Services and Start Server
async function startServer() {
  try {
    console.log('Initializing Ambica ERP Primary Database Service...');
    await DatabaseService.init('AMBICA_ENGINEERS');
    const dbStatus = await FirestoreService.getDatabaseStatus();
    console.log(
      `[DB:AMBICA_ENGINEERS] project=${dbStatus.AMBICA_ENGINEERS.projectId || 'unset'} connected=${dbStatus.AMBICA_ENGINEERS.connected}`
    );
    console.log(
      `[DB:AMBICA_PANELS]    project=${dbStatus.AMBICA_PANELS.projectId || 'unset'} connected=${dbStatus.AMBICA_PANELS.connected}`
    );

    app.listen(config.port, () => {
      console.log(`===================================================`);
      console.log(` Ambica Group ERP Server running on port ${config.port}`);
      console.log(` Separate Firebase Databases: Engineers + Panels`);
      console.log(`===================================================`);
    });
  } catch (err) {
    console.error('Fatal initialization error:', err);
    process.exit(1);
  }
}

startServer();
