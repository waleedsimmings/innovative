import express, { RequestHandler } from 'express';
import { applySecurityMiddleware } from '../src/shared/middleware/security';
import { requestIdMiddleware } from '../src/shared/middleware/requestId';
import { requestLogger } from '../src/shared/middleware/requestLogger';
import { errorHandler } from '../src/shared/middleware/errorHandler';
import { chatRateLimiter, subscriptionRateLimiter } from '../src/shared/middleware/rateLimiter';
import { validate } from '../src/shared/middleware/validation';
import { mockAuthenticate, mockVerifySignature } from './mocks/authProvider';
import {
  ChatController,
  askQuestionSchema,
  chatHistoryQuerySchema,
} from '../src/modules/chat/controllers/ChatController';
import {
  SubscriptionController,
  createSubscriptionSchema,
  toggleAutoRenewSchema,
} from '../src/modules/subscriptions/controllers/SubscriptionController';
import { ChatService } from '../src/modules/chat/domain/services/ChatService';
import { ChatRepository } from '../src/modules/chat/repositories/ChatRepository';
import { UsageRepository } from '../src/modules/chat/repositories/UsageRepository';
import { SubscriptionService } from '../src/modules/subscriptions/domain/services/SubscriptionService';
import { SubscriptionRepository } from '../src/modules/subscriptions/repositories/SubscriptionRepository';
import { PaymentRepository } from '../src/modules/subscriptions/repositories/PaymentRepository';
import { AuthenticatedRequest } from '../src/shared/types';

export function createTestApp(): express.Express {
  const app = express();

  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));

  applySecurityMiddleware(app);
  app.use(requestIdMiddleware as RequestHandler);
  app.use(requestLogger as RequestHandler);

  const chatRouter = express.Router();
  const chatRepo = new ChatRepository();
  const usageRepo = new UsageRepository();
  const subscriptionRepo = new SubscriptionRepository();
  const chatService = new ChatService(chatRepo, usageRepo, subscriptionRepo);
  const chatController = new ChatController(chatService);

  chatRouter.use(mockAuthenticate as RequestHandler, mockVerifySignature as RequestHandler);
  chatRouter.post('/ask', chatRateLimiter, validate(askQuestionSchema), (req, res, next) =>
    chatController.askQuestion(req as AuthenticatedRequest, res, next),
  );
  chatRouter.get(
    '/history',
    chatRateLimiter,
    validate(chatHistoryQuerySchema, 'query'),
    (req, res, next) => chatController.getChatHistory(req as AuthenticatedRequest, res, next),
  );
  chatRouter.get('/quota', chatRateLimiter, (req, res, next) =>
    chatController.getQuotaStatus(req as AuthenticatedRequest, res, next),
  );

  const subRouter = express.Router();
  const paymentRepo = new PaymentRepository();
  const subService = new SubscriptionService(subscriptionRepo, paymentRepo);
  const subController = new SubscriptionController(subService);

  subRouter.use(mockAuthenticate as RequestHandler, mockVerifySignature as RequestHandler);
  subRouter.post(
    '/',
    subscriptionRateLimiter,
    validate(createSubscriptionSchema),
    (req, res, next) => subController.createSubscription(req as AuthenticatedRequest, res, next),
  );
  subRouter.get('/', subscriptionRateLimiter, (req, res, next) =>
    subController.getMySubscriptions(req as AuthenticatedRequest, res, next),
  );
  subRouter.get('/:subscriptionId', subscriptionRateLimiter, (req, res, next) =>
    subController.getSubscription(req as AuthenticatedRequest, res, next),
  );
  subRouter.post('/:subscriptionId/cancel', subscriptionRateLimiter, (req, res, next) =>
    subController.cancelSubscription(req as AuthenticatedRequest, res, next),
  );
  subRouter.patch(
    '/:subscriptionId/auto-renew',
    subscriptionRateLimiter,
    validate(toggleAutoRenewSchema),
    (req, res, next) => subController.toggleAutoRenew(req as AuthenticatedRequest, res, next),
  );

  app.use('/api/v1/chat', chatRouter);
  app.use('/api/v1/subscriptions', subRouter);

  app.get('/api/v1/health', (_req, res) => {
    res.json({ success: true, data: { status: 'healthy' } });
  });

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    });
  });

  app.use(errorHandler);

  return app;
}
