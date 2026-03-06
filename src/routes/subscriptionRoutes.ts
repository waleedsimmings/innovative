import { Router, RequestHandler } from 'express';
import {
  SubscriptionController,
  createSubscriptionSchema,
  toggleAutoRenewSchema,
} from '../modules/subscriptions/controllers/SubscriptionController';
import { SubscriptionService } from '../modules/subscriptions/domain/services/SubscriptionService';
import { SubscriptionRepository } from '../modules/subscriptions/repositories/SubscriptionRepository';
import { PaymentRepository } from '../modules/subscriptions/repositories/PaymentRepository';
import { authenticate, authorize } from '../shared/middleware/auth';
import { verifyRequestSignature } from '../shared/middleware/requestSigning';
import { validate } from '../shared/middleware/validation';
import { subscriptionRateLimiter } from '../shared/middleware/rateLimiter';
import { AuthenticatedRequest, UserRole } from '../shared/types';

export function createSubscriptionRoutes(): Router {
  const router = Router();

  const subscriptionRepo = new SubscriptionRepository();
  const paymentRepo = new PaymentRepository();
  const subscriptionService = new SubscriptionService(subscriptionRepo, paymentRepo);
  const controller = new SubscriptionController(subscriptionService);

  router.use(authenticate as RequestHandler, verifyRequestSignature as RequestHandler);

  router.post('/', subscriptionRateLimiter, validate(createSubscriptionSchema), (req, res, next) =>
    controller.createSubscription(req as AuthenticatedRequest, res, next),
  );

  router.get('/', subscriptionRateLimiter, (req, res, next) =>
    controller.getMySubscriptions(req as AuthenticatedRequest, res, next),
  );

  router.get('/:subscriptionId', subscriptionRateLimiter, (req, res, next) =>
    controller.getSubscription(req as AuthenticatedRequest, res, next),
  );

  router.post('/:subscriptionId/cancel', subscriptionRateLimiter, (req, res, next) =>
    controller.cancelSubscription(req as AuthenticatedRequest, res, next),
  );

  router.patch(
    '/:subscriptionId/auto-renew',
    subscriptionRateLimiter,
    validate(toggleAutoRenewSchema),
    (req, res, next) => controller.toggleAutoRenew(req as AuthenticatedRequest, res, next),
  );

  router.get('/:subscriptionId/payments', subscriptionRateLimiter, (req, res, next) =>
    controller.getPaymentHistory(req as AuthenticatedRequest, res, next),
  );

  router.get('/payments/all', subscriptionRateLimiter, (req, res, next) =>
    controller.getPaymentHistory(req as AuthenticatedRequest, res, next),
  );

  router.post(
    '/admin/process-renewals',
    authorize(UserRole.ADMIN) as RequestHandler,
    (req, res, next) => controller.processRenewals(req as AuthenticatedRequest, res, next),
  );

  router.get('/admin/metrics', authorize(UserRole.ADMIN) as RequestHandler, (req, res, next) =>
    controller.getMetrics(req as AuthenticatedRequest, res, next),
  );

  return router;
}
