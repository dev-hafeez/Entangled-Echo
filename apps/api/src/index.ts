import { pathToFileURL } from 'url';
import path from 'path';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { pino } from 'pino';
import { config } from './config.js';
import { scrapeRouter } from './routes/scrape.js';
import { jobsRouter } from './routes/jobs.js';
import { accountsRouter } from './routes/accounts.js';
import { modelsRouter } from './routes/models.js';
import { mediaRouter } from './routes/media.js';
import { sessionRouter } from './routes/session.js';
import { onboardingRouter } from './routes/onboarding.js';
import { recommendationsRouter } from './routes/recommendations.js';
import { graphApiRouter } from './routes/graph.js';
import { notificationsRouter } from './routes/notifications.js';
import { calendarRouter } from './routes/calendar.js';
import { adminRouter } from './routes/admin.js';
import { visionRouter } from './routes/vision.js';
import { schedulerService } from './services/scheduler.js';
import { JobWorker } from './lib/queue.js';
import { startMaintenance } from './services/maintenance.js';
import {
  adminUnlessRead,
  authenticate,
  requireAdmin,
  requireAdminOrLocal,
  requireUser,
} from './middleware/auth.js';

const logger = pino({
  transport: {
    target: 'pino-pretty',
    options: { colorize: true },
  },
});

const app = express();

// Only the web app may call the API from a browser, with cookies (admin session).
const allowedOrigins = (process.env.WEB_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '10mb' }));

// Request logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} (${duration}ms)`);
  });
  next();
});

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'entangled-echo-api',
  });
});

// Identity for every request (Clerk user and/or admin session); guards below decide access.
app.use(authenticate);

// API Routes
//   media: public (used by <img> tags, which cannot send auth headers)
//   reads and per-user actions: signed-in user; destructive/global actions: admin session
app.use('/api/media', mediaRouter);
app.use('/api/scrape', requireUser, scrapeRouter);
app.use('/api/jobs', adminUnlessRead, jobsRouter);
app.use('/api/accounts', adminUnlessRead, accountsRouter);
app.use('/api/models', requireUser, modelsRouter);
app.use('/api/session', requireUser, sessionRouter);
app.use('/api/onboarding', requireUser, onboardingRouter);
app.use('/api/recommendations', requireUser, recommendationsRouter);
app.use('/api/graph', requireUser, graphApiRouter);
app.use('/api/notifications', requireUser, notificationsRouter);
app.use('/api/calendar', requireUser, calendarRouter);
app.use('/api/admin', requireAdmin, adminRouter);
app.use('/api/vision', requireUser, visionRouter);
app.use('/internal/tick', requireAdminOrLocal, async (req: Request, res: Response) => {
  const result = await schedulerService.runTick();
  res.json({ success: true, ...result });
});

// Centralized error handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  logger.error(err, 'Unhandled request error');
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV !== 'production' ? { stack: err.stack } : {}),
  });
});

// Start the server, worker and timers only when run directly (tests import `app` without side effects).
const isMain = process.argv[1] ? import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href : false;
if (isMain) startServer();

function startServer() {
  const server = app.listen(config.port, () => {
    logger.info(`EntangledEcho API server running on port ${config.port}`);
  });

  // Start background JobWorker inside the API process
  const worker = new JobWorker();
  worker.start().catch((err) => {
    logger.error(err, 'JobWorker crashed');
  });

  // Start 60-second automated publishing tick (FR-26)
  const tickInterval = setInterval(() => {
    schedulerService.runTick().catch((err) => {
      logger.warn({ err }, 'Automated publishing tick encountered an error');
    });
  }, 60000);

  // Weekly retrain (and opt-in re-scrape) so models track new data
  const stopMaintenance = startMaintenance();

  // Graceful shutdown
  const shutdown = () => {
    logger.info('Shutting down server and worker...');
    clearInterval(tickInterval);
    stopMaintenance();
    worker.stop();
    server.close(() => {
      logger.info('Server closed');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

export default app;
