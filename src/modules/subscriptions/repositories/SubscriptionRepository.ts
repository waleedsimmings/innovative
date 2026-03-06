import { Knex } from 'knex';
import { getDb } from '../../../infrastructure/database/connection';
import { SubscriptionBundle } from '../domain/entities/SubscriptionBundle';
import { SubscriptionStatus } from '../../../shared/types';
import { ActiveBundle } from '../../chat/domain/policies/QuotaPolicy';

export class SubscriptionRepository {
  async save(bundle: SubscriptionBundle): Promise<void> {
    await getDb()('subscription_bundles').insert(bundle.toRecord());
  }

  async update(bundle: SubscriptionBundle): Promise<void> {
    await getDb()('subscription_bundles').where({ id: bundle.id }).update({
      messages_used: bundle.messagesUsed,
      auto_renew: bundle.autoRenew,
      status: bundle.status,
      updated_at: new Date(),
    });
  }

  async findById(id: string, trx?: Knex.Transaction): Promise<SubscriptionBundle | null> {
    const db = trx || getDb();
    const record = (await db('subscription_bundles').where({ id }).first()) as
      | Record<string, unknown>
      | undefined;
    return record ? SubscriptionBundle.fromRecord(record) : null;
  }

  async findByUserId(userId: string): Promise<SubscriptionBundle[]> {
    const records = await getDb()('subscription_bundles')
      .where({ user_id: userId })
      .orderBy('created_at', 'desc');
    return records.map((r: Record<string, unknown>) => SubscriptionBundle.fromRecord(r));
  }

  async getActiveBundlesForQuota(userId: string, trx?: Knex.Transaction): Promise<ActiveBundle[]> {
    const db = trx || getDb();
    const query = db('subscription_bundles')
      .where({ user_id: userId, status: SubscriptionStatus.ACTIVE })
      .where('end_date', '>', new Date())
      .orderBy('created_at', 'asc');

    if (trx) {
      query.forUpdate();
    }

    const records = await query;
    return records.map((r: Record<string, unknown>) => ({
      id: r.id as string,
      tier: r.tier as ActiveBundle['tier'],
      maxMessages: r.max_messages as number,
      messagesUsed: r.messages_used as number,
    }));
  }

  async incrementBundleUsage(bundleId: string, trx?: Knex.Transaction): Promise<void> {
    const db = trx || getDb();
    await db('subscription_bundles')
      .where({ id: bundleId })
      .increment('messages_used', 1)
      .update({ updated_at: new Date() });
  }

  async findEligibleForRenewal(): Promise<SubscriptionBundle[]> {
    const records = await getDb()('subscription_bundles')
      .where({ auto_renew: true, status: SubscriptionStatus.ACTIVE })
      .where('end_date', '<=', new Date())
      .orderBy('end_date', 'asc');
    return records.map((r: Record<string, unknown>) => SubscriptionBundle.fromRecord(r));
  }

  async renewBundle(id: string, endDate: Date, renewalDate: Date): Promise<void> {
    await getDb()('subscription_bundles').where({ id }).update({
      end_date: endDate,
      renewal_date: renewalDate,
      messages_used: 0,
      updated_at: new Date(),
    });
  }

  async getMetrics(): Promise<{
    totalSubscriptions: number;
    activeSubscriptions: number;
    byTier: Record<string, number>;
    totalRevenue: number;
  }> {
    const db = getDb();

    const [{ count: total }] = await db('subscription_bundles').count('* as count');
    const [{ count: active }] = await db('subscription_bundles')
      .where({ status: SubscriptionStatus.ACTIVE })
      .count('* as count');

    const tierCounts = await db('subscription_bundles')
      .where({ status: SubscriptionStatus.ACTIVE })
      .select('tier')
      .count('* as count')
      .groupBy('tier');

    const byTier: Record<string, number> = {};
    for (const row of tierCounts) {
      byTier[row.tier as string] = Number(row.count);
    }

    const [{ sum: revenue }] = await db('payment_history')
      .where({ status: 'success' })
      .sum('amount as sum');

    return {
      totalSubscriptions: Number(total),
      activeSubscriptions: Number(active),
      byTier,
      totalRevenue: Number(revenue) || 0,
    };
  }

  async countActive(): Promise<number> {
    const [{ count }] = await getDb()('subscription_bundles')
      .where({ status: SubscriptionStatus.ACTIVE })
      .count('* as count');
    return Number(count);
  }
}
