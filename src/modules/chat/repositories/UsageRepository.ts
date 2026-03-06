import { Knex } from 'knex';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../../../infrastructure/database/connection';
import { MonthlyUsage } from '../domain/entities/MonthlyUsage';

export class UsageRepository {
  async getOrCreateMonthlyUsage(
    userId: string,
    month: Date,
    trx?: Knex.Transaction,
  ): Promise<MonthlyUsage> {
    const db = trx || getDb();

    let record = (await db('monthly_usage').where({ user_id: userId, month }).first()) as
      | Record<string, unknown>
      | undefined;

    if (!record) {
      const id = uuidv4();
      const rows = (await db('monthly_usage')
        .insert({
          id,
          user_id: userId,
          month,
          messages_used: 0,
          created_at: new Date(),
          updated_at: new Date(),
        })
        .onConflict(['user_id', 'month'])
        .merge(['updated_at'])
        .returning('*')) as Record<string, unknown>[];
      record = rows[0];
    }

    return MonthlyUsage.fromRecord(record);
  }

  async updateMonthlyUsage(usage: MonthlyUsage, trx?: Knex.Transaction): Promise<void> {
    const db = trx || getDb();
    await db('monthly_usage').where({ id: usage.id }).update({
      messages_used: usage.messagesUsed,
      updated_at: new Date(),
    });
  }

  /**
   * Execute a callback within a serializable transaction for atomic quota operations.
   */
  async withTransaction<T>(callback: (trx: Knex.Transaction) => Promise<T>): Promise<T> {
    const db = getDb();
    return db.transaction(
      async (trx) => {
        return callback(trx);
      },
      { isolationLevel: 'serializable' },
    );
  }
}
