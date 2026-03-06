import { SubscriptionBundle } from '../../../src/modules/subscriptions/domain/entities/SubscriptionBundle';
import { SubscriptionTier, BillingCycle, SubscriptionStatus } from '../../../src/shared/types';
import { v4 as uuidv4 } from 'uuid';

function createTestBundle(
  overrides: Partial<Parameters<typeof SubscriptionBundle.create>[0]> = {},
): SubscriptionBundle {
  const now = new Date();
  const endDate = new Date(now);
  endDate.setMonth(endDate.getMonth() + 1);

  return SubscriptionBundle.create({
    id: uuidv4(),
    userId: uuidv4(),
    tier: SubscriptionTier.BASIC,
    billingCycle: BillingCycle.MONTHLY,
    maxMessages: 10,
    messagesUsed: 0,
    price: 9.99,
    startDate: now,
    endDate,
    renewalDate: endDate,
    autoRenew: false,
    status: SubscriptionStatus.ACTIVE,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });
}

describe('SubscriptionBundle', () => {
  describe('create', () => {
    it('should create a valid subscription', () => {
      const bundle = createTestBundle();
      expect(bundle.isActive).toBe(true);
      expect(bundle.hasRemainingQuota).toBe(true);
      expect(bundle.remainingMessages).toBe(10);
    });

    it('should throw for invalid tier', () => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-explicit-any
      expect(() => createTestBundle({ tier: 'invalid' as any })).toThrow('Invalid tier');
    });

    it('should throw for invalid billing cycle', () => {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-explicit-any
      expect(() => createTestBundle({ billingCycle: 'weekly' as any })).toThrow(
        'Invalid billing cycle',
      );
    });

    it('should throw when start >= end date', () => {
      const now = new Date();
      expect(() => createTestBundle({ startDate: now, endDate: now })).toThrow(
        'Start date must be before end date',
      );
    });
  });

  describe('quota', () => {
    it('should report remaining messages correctly', () => {
      const bundle = createTestBundle({ maxMessages: 100, messagesUsed: 45 });
      expect(bundle.remainingMessages).toBe(55);
    });

    it('should report unlimited for enterprise', () => {
      const bundle = createTestBundle({ tier: SubscriptionTier.ENTERPRISE, maxMessages: -1 });
      expect(bundle.remainingMessages).toBe(Infinity);
      expect(bundle.hasRemainingQuota).toBe(true);
    });

    it('should report no quota when exhausted', () => {
      const bundle = createTestBundle({ maxMessages: 10, messagesUsed: 10 });
      expect(bundle.hasRemainingQuota).toBe(false);
      expect(bundle.remainingMessages).toBe(0);
    });

    it('should increment usage', () => {
      const bundle = createTestBundle({ maxMessages: 10, messagesUsed: 5 });
      bundle.incrementUsage();
      expect(bundle.messagesUsed).toBe(6);
    });

    it('should throw when incrementing exhausted bundle', () => {
      const bundle = createTestBundle({ maxMessages: 10, messagesUsed: 10 });
      expect(() => bundle.incrementUsage()).toThrow('Bundle quota exhausted');
    });
  });

  describe('lifecycle', () => {
    it('should cancel subscription', () => {
      const bundle = createTestBundle({ autoRenew: true });
      bundle.cancel();
      expect(bundle.status).toBe(SubscriptionStatus.CANCELLED);
      expect(bundle.autoRenew).toBe(false);
    });

    it('should deactivate subscription', () => {
      const bundle = createTestBundle();
      bundle.deactivate();
      expect(bundle.status).toBe(SubscriptionStatus.INACTIVE);
      expect(bundle.autoRenew).toBe(false);
    });

    it('should toggle auto-renew', () => {
      const bundle = createTestBundle({ autoRenew: false });
      bundle.setAutoRenew(true);
      expect(bundle.autoRenew).toBe(true);
    });
  });

  describe('calculateDates', () => {
    it('should add 1 month for monthly billing', () => {
      const start = new Date('2024-01-15');
      const { endDate } = SubscriptionBundle.calculateDates(BillingCycle.MONTHLY, start);
      expect(endDate.getMonth()).toBe(1); // February
    });

    it('should add 1 year for yearly billing', () => {
      const start = new Date('2024-01-15');
      const { endDate } = SubscriptionBundle.calculateDates(BillingCycle.YEARLY, start);
      expect(endDate.getFullYear()).toBe(2025);
    });
  });

  describe('pricing', () => {
    it('should return correct monthly price for basic', () => {
      expect(SubscriptionBundle.getPrice(SubscriptionTier.BASIC, BillingCycle.MONTHLY)).toBe(9.99);
    });

    it('should return correct yearly price for pro', () => {
      expect(SubscriptionBundle.getPrice(SubscriptionTier.PRO, BillingCycle.YEARLY)).toBe(299.99);
    });
  });

  describe('serialization', () => {
    it('should round-trip through toRecord/fromRecord', () => {
      const original = createTestBundle({ messagesUsed: 5 });
      const record = original.toRecord();
      const restored = SubscriptionBundle.fromRecord(record);
      expect(restored.id).toBe(original.id);
      expect(restored.tier).toBe(original.tier);
      expect(restored.messagesUsed).toBe(5);
    });
  });
});
