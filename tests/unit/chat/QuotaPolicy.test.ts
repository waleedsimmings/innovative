import { QuotaPolicy, ActiveBundle } from '../../../src/modules/chat/domain/policies/QuotaPolicy';
import { MonthlyUsage } from '../../../src/modules/chat/domain/entities/MonthlyUsage';
import { SubscriptionTier } from '../../../src/shared/types';
import { v4 as uuidv4 } from 'uuid';

function createMonthlyUsage(messagesUsed: number): MonthlyUsage {
  return MonthlyUsage.create({
    id: uuidv4(),
    userId: uuidv4(),
    month: new Date('2024-01-01'),
    messagesUsed,
  });
}

function createBundle(overrides: Partial<ActiveBundle> = {}): ActiveBundle {
  return {
    id: uuidv4(),
    tier: SubscriptionTier.BASIC,
    maxMessages: 10,
    messagesUsed: 0,
    ...overrides,
  };
}

describe('QuotaPolicy', () => {
  describe('check', () => {
    it('should allow when free quota is available', () => {
      const usage = createMonthlyUsage(0);
      const result = QuotaPolicy.check(usage, []);
      expect(result.allowed).toBe(true);
      expect(result.source).toBe('free');
    });

    it('should allow with 2 messages used (1 free remaining)', () => {
      const usage = createMonthlyUsage(2);
      const result = QuotaPolicy.check(usage, []);
      expect(result.allowed).toBe(true);
      expect(result.source).toBe('free');
    });

    it('should use subscription when free quota exhausted', () => {
      const usage = createMonthlyUsage(3);
      const bundle = createBundle({ messagesUsed: 5, maxMessages: 10 });
      const result = QuotaPolicy.check(usage, [bundle]);
      expect(result.allowed).toBe(true);
      expect(result.source).toBe('subscription');
      expect(result.bundleId).toBe(bundle.id);
    });

    it('should deny when both free and subscription quota exhausted', () => {
      const usage = createMonthlyUsage(3);
      const bundle = createBundle({ messagesUsed: 10, maxMessages: 10 });
      const result = QuotaPolicy.check(usage, [bundle]);
      expect(result.allowed).toBe(false);
      expect(result.reason).toBeDefined();
    });

    it('should deny when no subscriptions and free quota exhausted', () => {
      const usage = createMonthlyUsage(3);
      const result = QuotaPolicy.check(usage, []);
      expect(result.allowed).toBe(false);
    });

    it('should prefer enterprise (unlimited) bundles', () => {
      const usage = createMonthlyUsage(3);
      const basic = createBundle({
        tier: SubscriptionTier.BASIC,
        maxMessages: 10,
        messagesUsed: 5,
      });
      const enterprise = createBundle({
        tier: SubscriptionTier.ENTERPRISE,
        maxMessages: -1,
        messagesUsed: 100,
      });
      const result = QuotaPolicy.check(usage, [basic, enterprise]);
      expect(result.allowed).toBe(true);
      expect(result.bundleId).toBe(enterprise.id);
    });

    it('should use the latest bundle with remaining quota', () => {
      const usage = createMonthlyUsage(3);
      const bundle1 = createBundle({ messagesUsed: 10, maxMessages: 10 }); // exhausted
      const bundle2 = createBundle({ messagesUsed: 5, maxMessages: 10 }); // has quota
      const result = QuotaPolicy.check(usage, [bundle1, bundle2]);
      expect(result.allowed).toBe(true);
      expect(result.bundleId).toBe(bundle2.id);
    });
  });

  describe('findBundleWithQuota', () => {
    it('should return null when no bundles', () => {
      expect(QuotaPolicy.findBundleWithQuota([])).toBeNull();
    });

    it('should return null when all bundles exhausted', () => {
      const bundles = [
        createBundle({ messagesUsed: 10, maxMessages: 10 }),
        createBundle({ messagesUsed: 100, maxMessages: 100 }),
      ];
      expect(QuotaPolicy.findBundleWithQuota(bundles)).toBeNull();
    });

    it('should return enterprise bundle if available', () => {
      const bundles = [
        createBundle({ tier: SubscriptionTier.BASIC, maxMessages: 10, messagesUsed: 0 }),
        createBundle({ tier: SubscriptionTier.ENTERPRISE, maxMessages: -1, messagesUsed: 500 }),
      ];
      const result = QuotaPolicy.findBundleWithQuota(bundles);
      expect(result?.tier).toBe(SubscriptionTier.ENTERPRISE);
    });
  });

  describe('calculateBundleRemaining', () => {
    it('should calculate remaining for basic bundle', () => {
      const bundle = createBundle({ maxMessages: 10, messagesUsed: 3 });
      expect(QuotaPolicy.calculateBundleRemaining(bundle)).toBe(7);
    });

    it('should return Infinity for enterprise bundle', () => {
      const bundle = createBundle({ maxMessages: -1, messagesUsed: 1000 });
      expect(QuotaPolicy.calculateBundleRemaining(bundle)).toBe(Infinity);
    });

    it('should return 0 when fully exhausted', () => {
      const bundle = createBundle({ maxMessages: 10, messagesUsed: 10 });
      expect(QuotaPolicy.calculateBundleRemaining(bundle)).toBe(0);
    });
  });
});
