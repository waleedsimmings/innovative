import { v4 as uuidv4 } from 'uuid';
import { ChatMessage } from '../entities/ChatMessage';
import { MonthlyUsage } from '../entities/MonthlyUsage';
import { QuotaPolicy, QuotaCheckResult } from '../policies/QuotaPolicy';
import { MockOpenAIService } from './MockOpenAIService';
import { ChatRepository } from '../../repositories/ChatRepository';
import { UsageRepository } from '../../repositories/UsageRepository';
import { SubscriptionRepository } from '../../../subscriptions/repositories/SubscriptionRepository';
import { QuotaExhaustedError } from '../../../../shared/errors';

export interface ChatResult {
  message: ChatMessage;
  quotaSource: 'free' | 'subscription';
  remaining: {
    freeMessages: number;
    bundleMessages?: number;
  };
}

export class ChatService {
  constructor(
    private chatRepo: ChatRepository,
    private usageRepo: UsageRepository,
    private subscriptionRepo: SubscriptionRepository,
  ) {}

  async sendMessage(userId: string, question: string): Promise<ChatResult> {
    return this.usageRepo.withTransaction(async (trx) => {
      const currentMonth = MonthlyUsage.getCurrentMonth();
      const monthlyUsage = await this.usageRepo.getOrCreateMonthlyUsage(userId, currentMonth, trx);
      const activeBundles = await this.subscriptionRepo.getActiveBundlesForQuota(userId, trx);

      const quotaCheck: QuotaCheckResult = QuotaPolicy.check(monthlyUsage, activeBundles);

      if (!quotaCheck.allowed) {
        throw new QuotaExhaustedError();
      }

      const openaiResponse = await MockOpenAIService.generateResponse(question);

      const chatMessage = ChatMessage.create({
        id: uuidv4(),
        userId,
        question,
        answer: openaiResponse.answer,
        tokenUsage: openaiResponse.tokenUsage,
        createdAt: new Date(),
      });

      await this.chatRepo.save(chatMessage, trx);

      let remaining: ChatResult['remaining'];

      if (quotaCheck.source === 'free') {
        monthlyUsage.incrementUsage();
        await this.usageRepo.updateMonthlyUsage(monthlyUsage, trx);
        remaining = { freeMessages: monthlyUsage.freeMessagesRemaining };
      } else {
        await this.subscriptionRepo.incrementBundleUsage(quotaCheck.bundleId!, trx);
        const updatedBundle = await this.subscriptionRepo.findById(quotaCheck.bundleId!, trx);
        remaining = {
          freeMessages: 0,
          bundleMessages: updatedBundle
            ? updatedBundle.maxMessages === -1
              ? Infinity
              : updatedBundle.maxMessages - updatedBundle.messagesUsed
            : 0,
        };
      }

      return {
        message: chatMessage,
        quotaSource: quotaCheck.source,
        remaining,
      };
    });
  }

  async getUserChatHistory(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ messages: ChatMessage[]; total: number }> {
    return this.chatRepo.findByUserId(userId, page, limit);
  }

  async getQuotaStatus(userId: string): Promise<{
    freeMessagesRemaining: number;
    freeMessagesUsed: number;
    activeBundles: Array<{ id: string; tier: string; remaining: number }>;
  }> {
    const currentMonth = MonthlyUsage.getCurrentMonth();
    const monthlyUsage = await this.usageRepo.getOrCreateMonthlyUsage(userId, currentMonth);
    const activeBundles = await this.subscriptionRepo.getActiveBundlesForQuota(userId);

    return {
      freeMessagesRemaining: monthlyUsage.freeMessagesRemaining,
      freeMessagesUsed: monthlyUsage.messagesUsed,
      activeBundles: activeBundles.map((b) => ({
        id: b.id,
        tier: b.tier,
        remaining: b.maxMessages === -1 ? Infinity : b.maxMessages - b.messagesUsed,
      })),
    };
  }
}
