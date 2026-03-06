import { MockOpenAIService } from '../../../src/modules/chat/domain/services/MockOpenAIService';

describe('MockOpenAIService', () => {
  it('should return a non-empty answer', async () => {
    const result = await MockOpenAIService.generateResponse('What is AI?');
    expect(result.answer).toBeTruthy();
    expect(result.answer.length).toBeGreaterThan(0);
  });

  it('should return valid token usage', async () => {
    const result = await MockOpenAIService.generateResponse('Test question');
    expect(result.tokenUsage.promptTokens).toBeGreaterThan(0);
    expect(result.tokenUsage.completionTokens).toBeGreaterThan(0);
    expect(result.tokenUsage.totalTokens).toBe(
      result.tokenUsage.promptTokens + result.tokenUsage.completionTokens,
    );
  });

  it('should return deterministic answers for the same question', async () => {
    const result1 = await MockOpenAIService.generateResponse('Hello world');
    const result2 = await MockOpenAIService.generateResponse('Hello world');
    expect(result1.answer).toBe(result2.answer);
  });

  it('should simulate latency', async () => {
    const start = Date.now();
    await MockOpenAIService.generateResponse('Test');
    const elapsed = Date.now() - start;
    expect(elapsed).toBeGreaterThanOrEqual(150); // at least some latency
  });
});
