import express, { RequestHandler } from 'express';
import { applySecurityMiddleware } from './shared/middleware/security';
import { requestIdMiddleware } from './shared/middleware/requestId';
import { requestLogger } from './shared/middleware/requestLogger';
import { globalRateLimiter } from './shared/middleware/rateLimiter';
import { errorHandler } from './shared/middleware/errorHandler';
import { createRoutes } from './routes';

export function createApp(): express.Express {
  const app = express();

  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));

  applySecurityMiddleware(app);

  app.use(requestIdMiddleware as RequestHandler);
  app.use(requestLogger as RequestHandler);
  app.use(globalRateLimiter);

  app.use('/api/v1', createRoutes());

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    });
  });

  app.use(errorHandler);

  return app;
}
