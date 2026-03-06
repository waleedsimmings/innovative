import { Knex } from 'knex';
import { getDb } from '../../../infrastructure/database/connection';
import { ChatMessage } from '../domain/entities/ChatMessage';

export class ChatRepository {
  async save(message: ChatMessage, trx?: Knex.Transaction): Promise<void> {
    const db = trx || getDb();
    await db('chat_messages').insert(message.toRecord());
  }

  async findById(id: string): Promise<ChatMessage | null> {
    const record = (await getDb()('chat_messages').where({ id }).first()) as
      | Record<string, unknown>
      | undefined;
    return record ? ChatMessage.fromRecord(record) : null;
  }

  async findByUserId(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ messages: ChatMessage[]; total: number }> {
    const db = getDb();

    const [{ count }] = await db('chat_messages').where({ user_id: userId }).count('* as count');

    const records = (await db('chat_messages')
      .where({ user_id: userId })
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset((page - 1) * limit)) as Record<string, unknown>[];

    return {
      messages: records.map((r) => ChatMessage.fromRecord(r)),
      total: Number(count),
    };
  }

  async countAll(): Promise<number> {
    const [{ count }] = await getDb()('chat_messages').count('* as count');
    return Number(count);
  }
}
