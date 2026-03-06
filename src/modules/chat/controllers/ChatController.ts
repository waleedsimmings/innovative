import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest, ApiResponse, UserRole } from '../../../shared/types';
import { AuthorizationError, NotFoundError } from '../../../shared/errors';
import { ChatService } from '../domain/services/ChatService';

export const askQuestionSchema = z
  .object({
    question: z.string().min(1).max(4000),
  })
  .strict();

export const chatHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export class ChatController {
  constructor(private chatService: ChatService) {}

  async askQuestion(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { question } = req.body as z.infer<typeof askQuestionSchema>;
      const userId = req.user.id;

      const result = await this.chatService.sendMessage(userId, question);

      const response: ApiResponse = {
        success: true,
        data: {
          id: result.message.id,
          question: result.message.question,
          answer: result.message.answer,
          tokenUsage: result.message.tokenUsage,
          quotaSource: result.quotaSource,
          remaining: result.remaining,
          createdAt: result.message.createdAt.toISOString(),
        },
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }

  async getChatHistory(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { page, limit } = req.query as unknown as z.infer<typeof chatHistoryQuerySchema>;
      const userId = req.user.id;

      const { messages, total } = await this.chatService.getUserChatHistory(userId, page, limit);

      const response: ApiResponse = {
        success: true,
        data: messages.map((m) => ({
          id: m.id,
          question: m.question,
          answer: m.answer,
          tokenUsage: m.tokenUsage,
          createdAt: m.createdAt.toISOString(),
        })),
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
          pagination: { page, limit, total },
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  async getQuotaStatus(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user.id;
      const quota = await this.chatService.getQuotaStatus(userId);

      const response: ApiResponse = {
        success: true,
        data: quota,
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }

  /** Admin-only: get any user's chat history */
  async getUserChatHistoryAdmin(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (req.user.role !== UserRole.ADMIN) {
        throw new AuthorizationError();
      }

      const userId = req.params.userId as string;
      if (!userId) throw new NotFoundError('User');

      const page = Number(req.query.page) || 1;
      const limit = Math.min(Number(req.query.limit) || 20, 100);

      const { messages, total } = await this.chatService.getUserChatHistory(userId, page, limit);

      const response: ApiResponse = {
        success: true,
        data: messages.map((m) => ({
          id: m.id,
          question: m.question,
          answer: m.answer,
          tokenUsage: m.tokenUsage,
          createdAt: m.createdAt.toISOString(),
        })),
        meta: {
          requestId: req.requestId,
          timestamp: new Date().toISOString(),
          pagination: { page, limit, total },
        },
      };

      res.json(response);
    } catch (err) {
      next(err);
    }
  }
}
