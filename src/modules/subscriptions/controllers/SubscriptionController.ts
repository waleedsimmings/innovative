import { Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  ApiResponse,
  SubscriptionTier,
  BillingCycle,
  UserRole,
} from '../../../shared/types';
import { AuthorizationError } from '../../../shared/errors';
import { SubscriptionService } from '../domain/services/SubscriptionService';

export const createSubscriptionSchema = z
  .object({
    tier: z.nativeEnum(SubscriptionTier),
    billingCycle: z.nativeEnum(BillingCycle),
    autoRenew: z.boolean().default(false),
  })
  .strict();

export const toggleAutoRenewSchema = z
  .object({
    autoRenew: z.boolean(),
  })
  .strict();

export class SubscriptionController {
  constructor(private subscriptionService: SubscriptionService) {}

  async createSubscription(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = req.body as z.infer<typeof createSubscriptionSchema>;
      const userId = req.user.id;

      const { subscription, payment } = await this.subscriptionService.createSubscription(
        userId,
        input,
      );

      const response: ApiResponse = {
        success: true,
        data: {
          subscription: this.formatBundle(subscription),
          payment: {
            id: payment.id,
            amount: payment.amount,
            status: payment.status,
            createdAt: payment.createdAt.toISOString(),
          },
        },
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }

  async getMySubscriptions(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user.id;
      const subscriptions = await this.subscriptionService.getUserSubscriptions(userId);

      const response: ApiResponse = {
        success: true,
        data: subscriptions.map((s) => this.formatBundle(s)),
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  async getSubscription(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const subscriptionId = req.params.subscriptionId as string;
      const bundle = await this.subscriptionService.getSubscriptionById(
        req.user.id,
        subscriptionId,
        req.user.role,
      );

      const response: ApiResponse = {
        success: true,
        data: this.formatBundle(bundle),
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  async cancelSubscription(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const subscriptionId = req.params.subscriptionId as string;
      const bundle = await this.subscriptionService.cancelSubscription(req.user.id, subscriptionId);

      const response: ApiResponse = {
        success: true,
        data: this.formatBundle(bundle),
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  async toggleAutoRenew(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const subscriptionId = req.params.subscriptionId as string;
      const { autoRenew } = req.body as z.infer<typeof toggleAutoRenewSchema>;
      const bundle = await this.subscriptionService.toggleAutoRenew(
        req.user.id,
        subscriptionId,
        autoRenew,
      );

      const response: ApiResponse = {
        success: true,
        data: this.formatBundle(bundle),
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  async getPaymentHistory(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const subscriptionId = req.params.subscriptionId as string | undefined;
      const payments = await this.subscriptionService.getPaymentHistory(
        req.user.id,
        subscriptionId,
      );

      const response: ApiResponse = {
        success: true,
        data: payments.map((p) => ({
          id: p.id,
          subscriptionId: p.subscriptionId,
          amount: p.amount,
          status: p.status,
          failureReason: p.failureReason,
          createdAt: p.createdAt.toISOString(),
        })),
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  async processRenewals(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (req.user.role !== UserRole.ADMIN) {
        throw new AuthorizationError();
      }

      const result = await this.subscriptionService.processAutoRenewals();

      const response: ApiResponse = {
        success: true,
        data: result,
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  async getMetrics(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user.role !== UserRole.ADMIN) {
        throw new AuthorizationError();
      }

      const metrics = await this.subscriptionService.getMetrics();

      const response: ApiResponse = {
        success: true,
        data: metrics,
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  private formatBundle(bundle: {
    id: string;
    userId: string;
    tier: string;
    billingCycle: string;
    maxMessages: number;
    messagesUsed: number;
    price: number;
    startDate: Date;
    endDate: Date;
    renewalDate: Date | null;
    autoRenew: boolean;
    status: string;
    createdAt: Date;
  }): Record<string, unknown> {
    return {
      id: bundle.id,
      tier: bundle.tier,
      billingCycle: bundle.billingCycle,
      maxMessages: bundle.maxMessages,
      messagesUsed: bundle.messagesUsed,
      remaining: bundle.maxMessages === -1 ? 'unlimited' : bundle.maxMessages - bundle.messagesUsed,
      price: bundle.price,
      startDate: bundle.startDate.toISOString(),
      endDate: bundle.endDate.toISOString(),
      renewalDate: bundle.renewalDate?.toISOString() || null,
      autoRenew: bundle.autoRenew,
      status: bundle.status,
      createdAt: bundle.createdAt.toISOString(),
    };
  }
}
