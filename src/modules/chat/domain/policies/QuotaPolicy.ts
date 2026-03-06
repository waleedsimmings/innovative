import { MonthlyUsage } from '../entities/MonthlyUsage';
import { SubscriptionTier } from '../../../../shared/types';

export interface ActiveBundle {
  id: string;
  tier: SubscriptionTier;
  maxMessages: number;
  messagesUsed: number;
}

export interface QuotaCheckResult {
  allowed: boolean;
  source: 'free' | 'subscription';
  bundleId?: string;
  reason?: string;
}

export class QuotaPolicy {
  /**
   * Determines if a user can send a message by checking:
   * 1. Free monthly quota (3 messages/month, resets on 1st)
   * 2. Active subscription bundles (deduct from latest with remaining quota)
   */
  static check(monthlyUsage: MonthlyUsage, activeBundles: ActiveBundle[]): QuotaCheckResult {
    if (monthlyUsage.hasFreeQuota) {
      return { allowed: true, source: 'free' };
    }

    const bundleWithQuota = QuotaPolicy.findBundleWithQuota(activeBundles);
    if (bundleWithQuota) {
      return { allowed: true, source: 'subscription', bundleId: bundleWithQuota.id };
    }

    return {
      allowed: false,
      source: 'free',
      reason: 'No remaining quota. Purchase a subscription bundle to continue.',
    };
  }

  /**
   * Find the bundle with the latest remaining quota.
   * Enterprise (unlimited) bundles are preferred, then most recently added.
   */
  static findBundleWithQuota(bundles: ActiveBundle[]): ActiveBundle | null {
    const withQuota = bundles.filter((b) => b.maxMessages === -1 || b.messagesUsed < b.maxMessages);

    if (withQuota.length === 0) return null;

    const enterprise = withQuota.find((b) => b.maxMessages === -1);
    if (enterprise) return enterprise;

    return withQuota[withQuota.length - 1];
  }

  static calculateFreeRemaining(usage: MonthlyUsage): number {
    return usage.freeMessagesRemaining;
  }

  static calculateBundleRemaining(bundle: ActiveBundle): number {
    if (bundle.maxMessages === -1) return Infinity;
    return Math.max(0, bundle.maxMessages - bundle.messagesUsed);
  }
}
