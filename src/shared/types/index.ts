import { Request } from 'express';

export enum UserRole {
  USER = 'user',
  ADMIN = 'admin',
}

export enum SubscriptionTier {
  BASIC = 'basic',
  PRO = 'pro',
  ENTERPRISE = 'enterprise',
}

export enum BillingCycle {
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  CANCELLED = 'cancelled',
}

export enum PaymentStatus {
  SUCCESS = 'success',
  FAILED = 'failed',
}

export interface AuthenticatedUser {
  id: string;
  externalId: string;
  email: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
  requestId: string;
}

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    requestId: string;
    timestamp: string;
    pagination?: {
      page: number;
      limit: number;
      total: number;
    };
  };
}

export const TIER_CONFIG: Record<
  SubscriptionTier,
  { maxMessages: number; monthlyPrice: number; yearlyPrice: number }
> = {
  [SubscriptionTier.BASIC]: { maxMessages: 10, monthlyPrice: 9.99, yearlyPrice: 99.99 },
  [SubscriptionTier.PRO]: { maxMessages: 100, monthlyPrice: 29.99, yearlyPrice: 299.99 },
  [SubscriptionTier.ENTERPRISE]: { maxMessages: -1, monthlyPrice: 99.99, yearlyPrice: 999.99 }, // -1 = unlimited
};

export const FREE_MONTHLY_QUOTA = 3;
