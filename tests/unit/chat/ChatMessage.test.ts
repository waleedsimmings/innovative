import { ChatMessage } from '../../../src/modules/chat/domain/entities/ChatMessage';
import { v4 as uuidv4 } from 'uuid';

describe('ChatMessage', () => {
  it('should create a valid chat message', () => {
    const msg = ChatMessage.create({
      id: uuidv4(),
      userId: uuidv4(),
      question: 'What is TypeScript?',
      answer: 'TypeScript is a typed superset of JavaScript.',
      tokenUsage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      createdAt: new Date(),
    });

    expect(msg.question).toBe('What is TypeScript?');
    expect(msg.tokenUsage.totalTokens).toBe(30);
  });

  it('should throw on empty question', () => {
    expect(() =>
      ChatMessage.create({
        id: uuidv4(),
        userId: uuidv4(),
        question: '',
        answer: 'Some answer',
        tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        createdAt: new Date(),
      }),
    ).toThrow('Question cannot be empty');
  });

  it('should throw on empty answer', () => {
    expect(() =>
      ChatMessage.create({
        id: uuidv4(),
        userId: uuidv4(),
        question: 'Hello',
        answer: '',
        tokenUsage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        createdAt: new Date(),
      }),
    ).toThrow('Answer cannot be empty');
  });

  it('should throw on negative token usage', () => {
    expect(() =>
      ChatMessage.create({
        id: uuidv4(),
        userId: uuidv4(),
        question: 'Hello',
        answer: 'World',
        tokenUsage: { promptTokens: -1, completionTokens: 0, totalTokens: -1 },
        createdAt: new Date(),
      }),
    ).toThrow('Token usage cannot be negative');
  });

  it('should serialize and deserialize correctly', () => {
    const original = ChatMessage.create({
      id: uuidv4(),
      userId: uuidv4(),
      question: 'Test question',
      answer: 'Test answer',
      tokenUsage: { promptTokens: 5, completionTokens: 10, totalTokens: 15 },
      createdAt: new Date(),
    });

    const record = original.toRecord();
    const restored = ChatMessage.fromRecord(record);

    expect(restored.id).toBe(original.id);
    expect(restored.question).toBe(original.question);
    expect(restored.tokenUsage.totalTokens).toBe(15);
  });
});
