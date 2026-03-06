import { SubscriptionPolicy } from '../../../src/modules/subscriptions/domain/policies/SubscriptionPolicy';
import { SubscriptionBundle } from '../../../src/modules/subscriptions/domain/entities/SubscriptionBundle';
import { SubscriptionTier, BillingCycle, SubscriptionStatus } from '../../../src/shared/types';
import { v4 as uuidv4 } from 'uuid';

function createTestBundle(
  status: SubscriptionStatus = SubscriptionStatus.ACTIVE,
  userId: string = uuidv4(),
  autoRenew = false,
): SubscriptionBundle {
  const now = new Date();
  const endDate = new Date(now);
  endDate.setMonth(endDate.getMonth() + 1);

  return SubscriptionBundle.create({
    id: uuidv4(),
    userId,
    tier: SubscriptionTier.BASIC,
    billingCycle: BillingCycle.MONTHLY,
    maxMessages: 10,
    messagesUsed: 0,
    price: 9.99,
    startDate: now,
    endDate,
    renewalDate: endDate,
    autoRenew,
    status,
    createdAt: now,
    updatedAt: now,
  });
}

describe('SubscriptionPolicy', () => {
  describe('canCreateSubscription', () => {
    it('should allow when no existing subscriptions', () => {
      const result = SubscriptionPolicy.canCreateSubscription([]);
      expect(result.allowed).toBe(true);
    });

    it('should allow when under the limit', () => {
      const bundles = [createTestBundle(), createTestBundle()];
      const result = SubscriptionPolicy.canCreateSubscription(bundles);
      expect(result.allowed).toBe(true);
    });

    it('should deny when at max active subscriptions', () => {
      const bundles = Array.from({ length: 5 }, () => createTestBundle());
      const result = SubscriptionPolicy.canCreateSubscription(bundles);
      expect(result.allowed).toBe(false);
    });

    it('should not count inactive subscriptions', () => {
      const bundles = [
        createTestBundle(SubscriptionStatus.ACTIVE),
        createTestBundle(SubscriptionStatus.INACTIVE),
        createTestBundle(SubscriptionStatus.CANCELLED),
      ];
      const result = SubscriptionPolicy.canCreateSubscription(bundles);
      expect(result.allowed).toBe(true);
    });
  });

  describe('canCancel', () => {
    it('should allow owner to cancel', () => {
      const userId = uuidv4();
      const bundle = createTestBundle(SubscriptionStatus.ACTIVE, userId);
      const result = SubscriptionPolicy.canCancel(bundle, userId);
      expect(result.allowed).toBe(true);
    });

    it('should deny non-owner', () => {
      const bundle = createTestBundle(SubscriptionStatus.ACTIVE, uuidv4());
      const result = SubscriptionPolicy.canCancel(bundle, uuidv4());
      expect(result.allowed).toBe(false);
    });

    it('should deny cancellation of already cancelled subscription', () => {
      const userId = uuidv4();
      const bundle = createTestBundle(SubscriptionStatus.CANCELLED, userId);
      const result = SubscriptionPolicy.canCancel(bundle, userId);
      expect(result.allowed).toBe(false);
    });
  });

  describe('canModify', () => {
    it('should allow owner to modify active subscription', () => {
      const userId = uuidv4();
      const bundle = createTestBundle(SubscriptionStatus.ACTIVE, userId);
      const result = SubscriptionPolicy.canModify(bundle, userId);
      expect(result.allowed).toBe(true);
    });

    it('should deny modification of cancelled subscription', () => {
      const userId = uuidv4();
      const bundle = createTestBundle(SubscriptionStatus.CANCELLED, userId);
      const result = SubscriptionPolicy.canModify(bundle, userId);
      expect(result.allowed).toBe(false);
    });
  });

  describe('isEligibleForRenewal', () => {
    it('should be eligible when auto-renew is on and subscription is expired', () => {
      const userId = uuidv4();
      const past = new Date();
      past.setMonth(past.getMonth() - 2);
      const pastEnd = new Date();
      pastEnd.setMonth(pastEnd.getMonth() - 1);

      const bundle = SubscriptionBundle.create({
        id: uuidv4(),
        userId,
        tier: SubscriptionTier.BASIC,
        billingCycle: BillingCycle.MONTHLY,
        maxMessages: 10,
        messagesUsed: 0,
        price: 9.99,
        startDate: past,
        endDate: pastEnd,
        renewalDate: pastEnd,
        autoRenew: true,
        status: SubscriptionStatus.ACTIVE,
        createdAt: past,
        updatedAt: past,
      });

      expect(SubscriptionPolicy.isEligibleForRenewal(bundle)).toBe(true);
    });

    it('should not be eligible when auto-renew is off', () => {
      const bundle = createTestBundle(SubscriptionStatus.ACTIVE, uuidv4(), false);
      expect(SubscriptionPolicy.isEligibleForRenewal(bundle)).toBe(false);
    });
  });

  describe('simulatePayment', () => {
    it('should return success or failure', () => {
      const results = Array.from({ length: 100 }, () => SubscriptionPolicy.simulatePayment());
      const successes = results.filter((r) => r.success);
      const failures = results.filter((r) => !r.success);

      // With 20% failure rate, we should get a mix (statistically)
      expect(successes.length).toBeGreaterThan(0);
      expect(failures.length).toBeGreaterThan(0);

      for (const failure of failures) {
        expect(failure.failureReason).toBeTruthy();
      }
    });
  });
});
