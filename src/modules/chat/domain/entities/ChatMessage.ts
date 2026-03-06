export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ChatMessageProps {
  id: string;
  userId: string;
  question: string;
  answer: string;
  tokenUsage: TokenUsage;
  createdAt: Date;
}

export class ChatMessage {
  readonly id: string;
  readonly userId: string;
  readonly question: string;
  readonly answer: string;
  readonly tokenUsage: TokenUsage;
  readonly createdAt: Date;

  private constructor(props: ChatMessageProps) {
    this.id = props.id;
    this.userId = props.userId;
    this.question = props.question;
    this.answer = props.answer;
    this.tokenUsage = props.tokenUsage;
    this.createdAt = props.createdAt;
  }

  static create(props: ChatMessageProps): ChatMessage {
    if (!props.question || props.question.trim().length === 0) {
      throw new Error('Question cannot be empty');
    }
    if (!props.answer || props.answer.trim().length === 0) {
      throw new Error('Answer cannot be empty');
    }
    if (props.tokenUsage.totalTokens < 0) {
      throw new Error('Token usage cannot be negative');
    }
    return new ChatMessage(props);
  }

  toRecord(): Record<string, unknown> {
    return {
      id: this.id,
      user_id: this.userId,
      question: this.question,
      answer: this.answer,
      token_usage_prompt: this.tokenUsage.promptTokens,
      token_usage_completion: this.tokenUsage.completionTokens,
      token_usage_total: this.tokenUsage.totalTokens,
      created_at: this.createdAt,
    };
  }

  static fromRecord(record: Record<string, unknown>): ChatMessage {
    return new ChatMessage({
      id: record.id as string,
      userId: record.user_id as string,
      question: record.question as string,
      answer: record.answer as string,
      tokenUsage: {
        promptTokens: record.token_usage_prompt as number,
        completionTokens: record.token_usage_completion as number,
        totalTokens: record.token_usage_total as number,
      },
      createdAt: new Date(record.created_at as string),
    });
  }
}
