import { TokenUsage } from '../entities/ChatMessage';

export interface MockOpenAIResponse {
  answer: string;
  tokenUsage: TokenUsage;
}

export class MockOpenAIService {
  private static readonly RESPONSES = [
    'Based on my analysis, the answer involves several key considerations that we should explore together.',
    "That's an excellent question. Let me break it down into its core components for a comprehensive answer.",
    'From a technical perspective, there are multiple approaches to consider for this particular scenario.',
    "I'd recommend looking at this from both a theoretical and practical standpoint to get the best results.",
    'The solution to your question requires understanding the fundamental principles at play here.',
  ];

  /**
   * Simulates OpenAI API call with mocked latency (200-800ms).
   */
  static async generateResponse(question: string): Promise<MockOpenAIResponse> {
    const latencyMs = 200 + Math.random() * 600;
    await new Promise((resolve) => setTimeout(resolve, latencyMs));

    const answerIndex =
      Math.abs(MockOpenAIService.simpleHash(question)) % MockOpenAIService.RESPONSES.length;
    const answer = MockOpenAIService.RESPONSES[answerIndex];

    const promptTokens = Math.ceil(question.length / 4);
    const completionTokens = Math.ceil(answer.length / 4);

    return {
      answer,
      tokenUsage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
    };
  }

  private static simpleHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0;
    }
    return hash;
  }
}
