import { createApp } from './app';
import { config } from './config';
import { logger } from './shared/logging';
import { getDb, closeDb } from './infrastructure/database/connection';

async function bootstrap(): Promise<void> {
  try {
    const db = getDb();
    await db.raw('SELECT 1');
    logger.info('Database connection established');

    const app = createApp();
    const server = app.listen(config.port, () => {
      logger.info(`Server started on port ${config.port}`, {
        env: config.env,
        port: config.port,
      });
    });

    server.setTimeout(30_000);

    const shutdown = (signal: string): void => {
      logger.info(`${signal} received. Starting graceful shutdown...`);
      server.close(() => {
        closeDb()
          .then(() => {
            logger.info('Server shut down gracefully');
            process.exit(0);
          })
          .catch(() => {
            process.exit(1);
          });
      });

      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10_000);
    };

    process.on('SIGTERM', () => void shutdown('SIGTERM'));
    process.on('SIGINT', () => void shutdown('SIGINT'));
  } catch (err) {
    logger.error('Failed to start server', { error: err });
    process.exit(1);
  }
}

void bootstrap();
