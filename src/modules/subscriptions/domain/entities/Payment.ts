import { PaymentStatus } from '../../../../shared/types';

export interface PaymentProps {
  id: string;
  subscriptionId: string;
  userId: string;
  amount: number;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: Date;
}

export class Payment {
  readonly id: string;
  readonly subscriptionId: string;
  readonly userId: string;
  readonly amount: number;
  readonly status: PaymentStatus;
  readonly failureReason: string | null;
  readonly createdAt: Date;

  private constructor(props: PaymentProps) {
    this.id = props.id;
    this.subscriptionId = props.subscriptionId;
    this.userId = props.userId;
    this.amount = props.amount;
    this.status = props.status;
    this.failureReason = props.failureReason;
    this.createdAt = props.createdAt;
  }

  get isSuccess(): boolean {
    return this.status === PaymentStatus.SUCCESS;
  }

  static create(props: PaymentProps): Payment {
    if (props.amount < 0) {
      throw new Error('Payment amount cannot be negative');
    }
    return new Payment(props);
  }

  toRecord(): Record<string, unknown> {
    return {
      id: this.id,
      subscription_id: this.subscriptionId,
      user_id: this.userId,
      amount: this.amount,
      status: this.status,
      failure_reason: this.failureReason,
      created_at: this.createdAt,
    };
  }

  static fromRecord(record: Record<string, unknown>): Payment {
    return new Payment({
      id: record.id as string,
      subscriptionId: record.subscription_id as string,
      userId: record.user_id as string,
      amount: Number(record.amount),
      status: record.status as PaymentStatus,
      failureReason: (record.failure_reason as string) || null,
      createdAt: new Date(record.created_at as string),
    });
  }
}
