import { v4 as uuidv4 } from 'uuid';
import { SubscriptionBundle } from '../entities/SubscriptionBundle';
import { Payment } from '../entities/Payment';
import { SubscriptionPolicy } from '../policies/SubscriptionPolicy';
import { SubscriptionRepository } from '../../repositories/SubscriptionRepository';
import { PaymentRepository } from '../../repositories/PaymentRepository';
import {
  SubscriptionTier,
  BillingCycle,
  SubscriptionStatus,
  PaymentStatus,
  UserRole,
} from '../../../../shared/types';
import {
  NotFoundError,
  AuthorizationError,
  PaymentError,
  ConflictError,
} from '../../../../shared/errors';
import { logger } from '../../../../shared/logging';

export interface CreateSubscriptionInput {
  tier: SubscriptionTier;
  billingCycle: BillingCycle;
  autoRenew: boolean;
}

export class SubscriptionService {
  constructor(
    private subscriptionRepo: SubscriptionRepository,
    private paymentRepo: PaymentRepository,
  ) {}

  async createSubscription(
    userId: string,
    input: CreateSubscriptionInput,
  ): Promise<{ subscription: SubscriptionBundle; payment: Payment }> {
    const existing = await this.subscriptionRepo.findByUserId(userId);
    const policyResult = SubscriptionPolicy.canCreateSubscription(existing);

    if (!policyResult.allowed) {
      throw new ConflictError(policyResult.reason!);
    }

    const price = SubscriptionBundle.getPrice(input.tier, input.billingCycle);
    const maxMessages = SubscriptionBundle.getMaxMessages(input.tier);
    const { endDate, renewalDate } = SubscriptionBundle.calculateDates(input.billingCycle);

    const paymentResult = SubscriptionPolicy.simulatePayment();

    const subscriptionId = uuidv4();
    const paymentId = uuidv4();
    const now = new Date();

    const payment = Payment.create({
      id: paymentId,
      subscriptionId,
      userId,
      amount: price,
      status: paymentResult.success ? PaymentStatus.SUCCESS : PaymentStatus.FAILED,
      failureReason: paymentResult.failureReason,
      createdAt: now,
    });

    const subscription = SubscriptionBundle.create({
      id: subscriptionId,
      userId,
      tier: input.tier,
      billingCycle: input.billingCycle,
      maxMessages,
      messagesUsed: 0,
      price,
      startDate: now,
      endDate,
      renewalDate: input.autoRenew ? renewalDate : null,
      autoRenew: input.autoRenew,
      status: paymentResult.success ? SubscriptionStatus.ACTIVE : SubscriptionStatus.INACTIVE,
      createdAt: now,
      updatedAt: now,
    });

    await this.subscriptionRepo.save(subscription);
    await this.paymentRepo.save(payment);

    if (!paymentResult.success) {
      throw new PaymentError(`Payment failed: ${paymentResult.failureReason}`);
    }

    logger.info('Subscription created', { subscriptionId, userId, tier: input.tier });
    return { subscription, payment };
  }

  async cancelSubscription(userId: string, subscriptionId: string): Promise<SubscriptionBundle> {
    const bundle = await this.subscriptionRepo.findById(subscriptionId);
    if (!bundle) throw new NotFoundError('Subscription');

    const policyResult = SubscriptionPolicy.canCancel(bundle, userId);
    if (!policyResult.allowed) {
      throw new AuthorizationError(policyResult.reason);
    }

    bundle.cancel();
    await this.subscriptionRepo.update(bundle);

    logger.info('Subscription cancelled', { subscriptionId, userId });
    return bundle;
  }

  async toggleAutoRenew(
    userId: string,
    subscriptionId: string,
    autoRenew: boolean,
  ): Promise<SubscriptionBundle> {
    const bundle = await this.subscriptionRepo.findById(subscriptionId);
    if (!bundle) throw new NotFoundError('Subscription');

    const policyResult = SubscriptionPolicy.canModify(bundle, userId);
    if (!policyResult.allowed) {
      throw new AuthorizationError(policyResult.reason);
    }

    bundle.setAutoRenew(autoRenew);
    await this.subscriptionRepo.update(bundle);

    return bundle;
  }

  async getUserSubscriptions(userId: string): Promise<SubscriptionBundle[]> {
    return this.subscriptionRepo.findByUserId(userId);
  }

  async getSubscriptionById(
    userId: string,
    subscriptionId: string,
    role: UserRole,
  ): Promise<SubscriptionBundle> {
    const bundle = await this.subscriptionRepo.findById(subscriptionId);
    if (!bundle) throw new NotFoundError('Subscription');

    if (bundle.userId !== userId && role !== UserRole.ADMIN) {
      throw new AuthorizationError();
    }

    return bundle;
  }

  /**
   * Process auto-renewals for all expired subscriptions with auto_renew enabled.
   * This would typically be called by a cron job.
   */
  async processAutoRenewals(): Promise<{ renewed: number; failed: number }> {
    const eligible = await this.subscriptionRepo.findEligibleForRenewal();
    let renewed = 0;
    let failed = 0;

    for (const bundle of eligible) {
      const paymentResult = SubscriptionPolicy.simulatePayment();
      const paymentId = uuidv4();

      const payment = Payment.create({
        id: paymentId,
        subscriptionId: bundle.id,
        userId: bundle.userId,
        amount: bundle.price,
        status: paymentResult.success ? PaymentStatus.SUCCESS : PaymentStatus.FAILED,
        failureReason: paymentResult.failureReason,
        createdAt: new Date(),
      });

      await this.paymentRepo.save(payment);

      if (paymentResult.success) {
        const { endDate, renewalDate } = SubscriptionBundle.calculateDates(bundle.billingCycle);
        await this.subscriptionRepo.renewBundle(bundle.id, endDate, renewalDate);
        renewed++;
        logger.info('Subscription renewed', { subscriptionId: bundle.id });
      } else {
        bundle.deactivate();
        await this.subscriptionRepo.update(bundle);
        failed++;
        logger.warn('Subscription renewal failed', {
          subscriptionId: bundle.id,
          reason: paymentResult.failureReason,
        });
      }
    }

    return { renewed, failed };
  }

  async getPaymentHistory(userId: string, subscriptionId?: string): Promise<Payment[]> {
    if (subscriptionId) {
      const bundle = await this.subscriptionRepo.findById(subscriptionId);
      if (!bundle) throw new NotFoundError('Subscription');
      if (bundle.userId !== userId) throw new AuthorizationError();
      return this.paymentRepo.findBySubscriptionId(subscriptionId);
    }
    return this.paymentRepo.findByUserId(userId);
  }

  async getMetrics(): Promise<{
    totalSubscriptions: number;
    activeSubscriptions: number;
    byTier: Record<string, number>;
    totalRevenue: number;
  }> {
    return this.subscriptionRepo.getMetrics();
  }
}
