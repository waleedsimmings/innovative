import { Router, Request, Response, RequestHandler } from 'express';
import { createChatRoutes } from './chatRoutes';
import { createSubscriptionRoutes } from './subscriptionRoutes';
import { getDb } from '../infrastructure/database/connection';
import { ChatRepository } from '../modules/chat/repositories/ChatRepository';
import { SubscriptionRepository } from '../modules/subscriptions/repositories/SubscriptionRepository';
import { authenticate, authorize } from '../shared/middleware/auth';
import { verifyRequestSignature } from '../shared/middleware/requestSigning';
import { AuthenticatedRequest, UserRole } from '../shared/types';

export function createRoutes(): Router {
  const router = Router();

  router.get('/health', async (_req: Request, res: Response) => {
    try {
      await getDb().raw('SELECT 1');
      res.json({
        success: true,
        data: {
          status: 'healthy',
          timestamp: new Date().toISOString(),
          uptime: process.uptime(),
          environment: process.env.NODE_ENV || 'development',
        },
      });
    } catch {
      res.status(503).json({
        success: false,
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Database connection failed' },
      });
    }
  });

  router.get(
    '/metrics',
    authenticate as RequestHandler,
    verifyRequestSignature as RequestHandler,
    authorize(UserRole.ADMIN) as RequestHandler,
    async (req: Request, res: Response) => {
      try {
        const chatRepo = new ChatRepository();
        const subscriptionRepo = new SubscriptionRepository();

        const [totalMessages, activeSubscriptions] = await Promise.all([
          chatRepo.countAll(),
          subscriptionRepo.countActive(),
        ]);

        res.json({
          success: true,
          data: {
            totalMessages,
            activeSubscriptions,
            uptime: process.uptime(),
            memoryUsage: process.memoryUsage(),
            timestamp: new Date().toISOString(),
          },
          meta: {
            requestId: (req as AuthenticatedRequest).requestId,
            timestamp: new Date().toISOString(),
          },
        });
      } catch {
        res.status(500).json({
          success: false,
          error: { code: 'METRICS_ERROR', message: 'Failed to collect metrics' },
        });
      }
    },
  );

  router.use('/chat', createChatRoutes());
  router.use('/subscriptions', createSubscriptionRoutes());

  return router;
}
