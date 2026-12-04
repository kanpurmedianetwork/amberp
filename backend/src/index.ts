import express from 'express';
import cors from 'cors';
import { config } from './config';
import { DatabaseService } from './services/database.service';
import { FirestoreService } from './services/firestore.service';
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

const allowedOrigins = config.corsOrigin
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*')) {
        return callback(null, true);
      }
      const normalized = origin.trim().replace(/\/+$/, '');
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Root & Health Checks
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    service: 'Ambica Engineers ERP Backend API',
    version: '1.0.0',
    documentation: 'Ambica Sales & Document Processing ERP',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth',
      dashboard: '/api/dashboard',
      customers: '/api/customers',
      products: '/api/products',
      enquiries: '/api/enquiries',
      orders: '/api/orders',
      quotations: '/api/quotations',
      pi: '/api/pi',
      documents: '/api/documents',
      settings: '/api/settings'
    }
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Ambica Engineers ERP Backend',
    version: '1.0.0',
  });
});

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

// Global Error Handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('[SERVER ERROR]:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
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
