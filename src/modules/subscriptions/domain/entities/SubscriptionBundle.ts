import {
  SubscriptionTier,
  BillingCycle,
  SubscriptionStatus,
  TIER_CONFIG,
} from '../../../../shared/types';

export interface SubscriptionBundleProps {
  id: string;
  userId: string;
  tier: SubscriptionTier;
  billingCycle: BillingCycle;
  maxMessages: number;
  messagesUsed: number;
  price: number;
  startDate: Date;
  endDate: Date;
  renewalDate: Date | null;
  autoRenew: boolean;
  status: SubscriptionStatus;
  createdAt: Date;
  updatedAt: Date;
}

export class SubscriptionBundle {
  readonly id: string;
  readonly userId: string;
  readonly tier: SubscriptionTier;
  readonly billingCycle: BillingCycle;
  readonly maxMessages: number;
  readonly price: number;
  readonly startDate: Date;
  readonly createdAt: Date;
  private _messagesUsed: number;
  private _endDate: Date;
  private _renewalDate: Date | null;
  private _autoRenew: boolean;
  private _status: SubscriptionStatus;
  private _updatedAt: Date;

  private constructor(props: SubscriptionBundleProps) {
    this.id = props.id;
    this.userId = props.userId;
    this.tier = props.tier;
    this.billingCycle = props.billingCycle;
    this.maxMessages = props.maxMessages;
    this.price = props.price;
    this.startDate = props.startDate;
    this.createdAt = props.createdAt;
    this._messagesUsed = props.messagesUsed;
    this._endDate = props.endDate;
    this._renewalDate = props.renewalDate;
    this._autoRenew = props.autoRenew;
    this._status = props.status;
    this._updatedAt = props.updatedAt;
  }

  get messagesUsed(): number {
    return this._messagesUsed;
  }
  get endDate(): Date {
    return this._endDate;
  }
  get renewalDate(): Date | null {
    return this._renewalDate;
  }
  get autoRenew(): boolean {
    return this._autoRenew;
  }
  get status(): SubscriptionStatus {
    return this._status;
  }
  get updatedAt(): Date {
    return this._updatedAt;
  }

  get isActive(): boolean {
    return this._status === SubscriptionStatus.ACTIVE;
  }

  get hasRemainingQuota(): boolean {
    if (this.maxMessages === -1) return true;
    return this._messagesUsed < this.maxMessages;
  }

  get remainingMessages(): number {
    if (this.maxMessages === -1) return Infinity;
    return Math.max(0, this.maxMessages - this._messagesUsed);
  }

  get isExpired(): boolean {
    return new Date() > this._endDate;
  }

  incrementUsage(): void {
    if (this.maxMessages !== -1 && this._messagesUsed >= this.maxMessages) {
      throw new Error('Bundle quota exhausted');
    }
    this._messagesUsed += 1;
    this._updatedAt = new Date();
  }

  cancel(): void {
    this._autoRenew = false;
    this._status = SubscriptionStatus.CANCELLED;
    this._updatedAt = new Date();
  }

  deactivate(): void {
    this._status = SubscriptionStatus.INACTIVE;
    this._autoRenew = false;
    this._updatedAt = new Date();
  }

  setAutoRenew(enabled: boolean): void {
    this._autoRenew = enabled;
    this._updatedAt = new Date();
  }

  static create(props: SubscriptionBundleProps): SubscriptionBundle {
    if (!Object.values(SubscriptionTier).includes(props.tier)) {
      throw new Error(`Invalid tier: ${props.tier}`);
    }
    if (!Object.values(BillingCycle).includes(props.billingCycle)) {
      throw new Error(`Invalid billing cycle: ${props.billingCycle}`);
    }
    if (props.startDate >= props.endDate) {
      throw new Error('Start date must be before end date');
    }
    return new SubscriptionBundle(props);
  }

  static calculateDates(
    billingCycle: BillingCycle,
    startDate: Date = new Date(),
  ): { endDate: Date; renewalDate: Date } {
    const end = new Date(startDate);
    if (billingCycle === BillingCycle.MONTHLY) {
      end.setMonth(end.getMonth() + 1);
    } else {
      end.setFullYear(end.getFullYear() + 1);
    }
    return { endDate: end, renewalDate: end };
  }

  static getPrice(tier: SubscriptionTier, billingCycle: BillingCycle): number {
    const cfg = TIER_CONFIG[tier];
    return billingCycle === BillingCycle.MONTHLY ? cfg.monthlyPrice : cfg.yearlyPrice;
  }

  static getMaxMessages(tier: SubscriptionTier): number {
    return TIER_CONFIG[tier].maxMessages;
  }

  toRecord(): Record<string, unknown> {
    return {
      id: this.id,
      user_id: this.userId,
      tier: this.tier,
      billing_cycle: this.billingCycle,
      max_messages: this.maxMessages,
      messages_used: this._messagesUsed,
      price: this.price,
      start_date: this.startDate,
      end_date: this._endDate,
      renewal_date: this._renewalDate,
      auto_renew: this._autoRenew,
      status: this._status,
      created_at: this.createdAt,
      updated_at: this._updatedAt,
    };
  }

  static fromRecord(record: Record<string, unknown>): SubscriptionBundle {
    return new SubscriptionBundle({
      id: record.id as string,
      userId: record.user_id as string,
      tier: record.tier as SubscriptionTier,
      billingCycle: record.billing_cycle as BillingCycle,
      maxMessages: record.max_messages as number,
      messagesUsed: record.messages_used as number,
      price: Number(record.price),
      startDate: new Date(record.start_date as string),
      endDate: new Date(record.end_date as string),
      renewalDate: record.renewal_date ? new Date(record.renewal_date as string) : null,
      autoRenew: record.auto_renew as boolean,
      status: record.status as SubscriptionStatus,
      createdAt: new Date(record.created_at as string),
      updatedAt: new Date(record.updated_at as string),
    });
  }
}
