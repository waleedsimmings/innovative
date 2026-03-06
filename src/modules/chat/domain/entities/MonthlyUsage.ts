import { FREE_MONTHLY_QUOTA } from '../../../../shared/types';

export interface MonthlyUsageProps {
  id: string;
  userId: string;
  month: Date;
  messagesUsed: number;
}

export class MonthlyUsage {
  readonly id: string;
  readonly userId: string;
  readonly month: Date;
  private _messagesUsed: number;

  private constructor(props: MonthlyUsageProps) {
    this.id = props.id;
    this.userId = props.userId;
    this.month = props.month;
    this._messagesUsed = props.messagesUsed;
  }

  get messagesUsed(): number {
    return this._messagesUsed;
  }

  get freeMessagesRemaining(): number {
    return Math.max(0, FREE_MONTHLY_QUOTA - this._messagesUsed);
  }

  get hasFreeQuota(): boolean {
    return this._messagesUsed < FREE_MONTHLY_QUOTA;
  }

  incrementUsage(): void {
    this._messagesUsed += 1;
  }

  static create(props: MonthlyUsageProps): MonthlyUsage {
    return new MonthlyUsage(props);
  }

  static getCurrentMonth(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  }

  toRecord(): Record<string, unknown> {
    return {
      id: this.id,
      user_id: this.userId,
      month: this.month,
      messages_used: this._messagesUsed,
      updated_at: new Date(),
    };
  }

  static fromRecord(record: Record<string, unknown>): MonthlyUsage {
    return new MonthlyUsage({
      id: record.id as string,
      userId: record.user_id as string,
      month: new Date(record.month as string),
      messagesUsed: record.messages_used as number,
    });
  }
}
