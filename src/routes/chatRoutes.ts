import { Router, RequestHandler } from 'express';
import {
  ChatController,
  askQuestionSchema,
  chatHistoryQuerySchema,
} from '../modules/chat/controllers/ChatController';
import { ChatService } from '../modules/chat/domain/services/ChatService';
import { ChatRepository } from '../modules/chat/repositories/ChatRepository';
import { UsageRepository } from '../modules/chat/repositories/UsageRepository';
import { SubscriptionRepository } from '../modules/subscriptions/repositories/SubscriptionRepository';
import { authenticate, authorize } from '../shared/middleware/auth';
import { verifyRequestSignature } from '../shared/middleware/requestSigning';
import { validate } from '../shared/middleware/validation';
import { chatRateLimiter } from '../shared/middleware/rateLimiter';
import { AuthenticatedRequest, UserRole } from '../shared/types';

export function createChatRoutes(): Router {
  const router = Router();

  const chatRepo = new ChatRepository();
  const usageRepo = new UsageRepository();
  const subscriptionRepo = new SubscriptionRepository();
  const chatService = new ChatService(chatRepo, usageRepo, subscriptionRepo);
  const controller = new ChatController(chatService);

  router.use(authenticate as RequestHandler, verifyRequestSignature as RequestHandler);

  router.post('/ask', chatRateLimiter, validate(askQuestionSchema), (req, res, next) =>
    controller.askQuestion(req as AuthenticatedRequest, res, next),
  );

  router.get(
    '/history',
    chatRateLimiter,
    validate(chatHistoryQuerySchema, 'query'),
    (req, res, next) => controller.getChatHistory(req as AuthenticatedRequest, res, next),
  );

  router.get('/quota', chatRateLimiter, (req, res, next) =>
    controller.getQuotaStatus(req as AuthenticatedRequest, res, next),
  );

  router.get(
    '/admin/users/:userId/history',
    authorize(UserRole.ADMIN) as RequestHandler,
    (req, res, next) => controller.getUserChatHistoryAdmin(req as AuthenticatedRequest, res, next),
  );

  return router;
}
