import { MonthlyUsage } from '../../../src/modules/chat/domain/entities/MonthlyUsage';
import { v4 as uuidv4 } from 'uuid';

describe('MonthlyUsage', () => {
  it('should create with zero usage', () => {
    const usage = MonthlyUsage.create({
      id: uuidv4(),
      userId: uuidv4(),
      month: new Date('2024-01-01'),
      messagesUsed: 0,
    });

    expect(usage.messagesUsed).toBe(0);
    expect(usage.hasFreeQuota).toBe(true);
    expect(usage.freeMessagesRemaining).toBe(3);
  });

  it('should correctly track free quota after usage', () => {
    const usage = MonthlyUsage.create({
      id: uuidv4(),
      userId: uuidv4(),
      month: new Date('2024-01-01'),
      messagesUsed: 2,
    });

    expect(usage.hasFreeQuota).toBe(true);
    expect(usage.freeMessagesRemaining).toBe(1);
  });

  it('should report no free quota when all used', () => {
    const usage = MonthlyUsage.create({
      id: uuidv4(),
      userId: uuidv4(),
      month: new Date('2024-01-01'),
      messagesUsed: 3,
    });

    expect(usage.hasFreeQuota).toBe(false);
    expect(usage.freeMessagesRemaining).toBe(0);
  });

  it('should increment usage', () => {
    const usage = MonthlyUsage.create({
      id: uuidv4(),
      userId: uuidv4(),
      month: new Date('2024-01-01'),
      messagesUsed: 1,
    });

    usage.incrementUsage();
    expect(usage.messagesUsed).toBe(2);
    expect(usage.freeMessagesRemaining).toBe(1);
  });

  it('should get current month as 1st of month', () => {
    const month = MonthlyUsage.getCurrentMonth();
    expect(month.getUTCDate()).toBe(1);
  });
});
