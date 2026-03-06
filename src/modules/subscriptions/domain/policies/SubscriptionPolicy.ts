import { SubscriptionBundle } from '../entities/SubscriptionBundle';
import { SubscriptionStatus } from '../../../../shared/types';

export class SubscriptionPolicy {
  /**
   * A user can create a new subscription if they don't have
   * too many active subscriptions of the same tier.
   */
  static canCreateSubscription(
    existingBundles: SubscriptionBundle[],
    maxActiveBundles = 5,
  ): { allowed: boolean; reason?: string } {
    const activeCount = existingBundles.filter((b) => b.isActive).length;

    if (activeCount >= maxActiveBundles) {
      return {
        allowed: false,
        reason: `Maximum of ${maxActiveBundles} active subscriptions allowed.`,
      };
    }

    return { allowed: true };
  }

  /**
   * Only the owner can cancel their subscription.
   */
  static canCancel(
    bundle: SubscriptionBundle,
    userId: string,
  ): { allowed: boolean; reason?: string } {
    if (bundle.userId !== userId) {
      return { allowed: false, reason: 'Not authorized to cancel this subscription.' };
    }

    if (bundle.status === SubscriptionStatus.CANCELLED) {
      return { allowed: false, reason: 'Subscription is already cancelled.' };
    }

    return { allowed: true };
  }

  /**
   * Only the owner can modify their subscription settings.
   */
  static canModify(
    bundle: SubscriptionBundle,
    userId: string,
  ): { allowed: boolean; reason?: string } {
    if (bundle.userId !== userId) {
      return { allowed: false, reason: 'Not authorized to modify this subscription.' };
    }

    if (bundle.status === SubscriptionStatus.CANCELLED) {
      return { allowed: false, reason: 'Cannot modify a cancelled subscription.' };
    }

    return { allowed: true };
  }

  /**
   * A subscription is eligible for renewal if auto-renew is enabled
   * and it's not cancelled.
   */
  static isEligibleForRenewal(bundle: SubscriptionBundle): boolean {
    return bundle.autoRenew && bundle.status === SubscriptionStatus.ACTIVE && bundle.isExpired;
  }

  /**
   * Simulate payment: ~20% chance of failure.
   */
  static simulatePayment(): { success: boolean; failureReason: string | null } {
    const random = Math.random();
    if (random < 0.2) {
      const reasons = [
        'Insufficient funds',
        'Card declined',
        'Payment gateway timeout',
        'Card expired',
      ];
      return {
        success: false,
        failureReason: reasons[Math.floor(Math.random() * reasons.length)],
      };
    }
    return { success: true, failureReason: null };
  }
}
