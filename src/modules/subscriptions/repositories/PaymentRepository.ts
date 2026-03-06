import { getDb } from '../../../infrastructure/database/connection';
import { Payment } from '../domain/entities/Payment';

export class PaymentRepository {
  async save(payment: Payment): Promise<void> {
    await getDb()('payment_history').insert(payment.toRecord());
  }

  async findBySubscriptionId(subscriptionId: string): Promise<Payment[]> {
    const records = await getDb()('payment_history')
      .where({ subscription_id: subscriptionId })
      .orderBy('created_at', 'desc');
    return records.map((r: Record<string, unknown>) => Payment.fromRecord(r));
  }

  async findByUserId(userId: string): Promise<Payment[]> {
    const records = await getDb()('payment_history')
      .where({ user_id: userId })
      .orderBy('created_at', 'desc');
    return records.map((r: Record<string, unknown>) => Payment.fromRecord(r));
  }
}
