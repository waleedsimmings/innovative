import supertest from 'supertest';
import { createTestApp } from '../setup';
import { TEST_USERS, getSignedHeaders } from '../mocks/authProvider';

interface ErrorBody {
  success: boolean;
  error: { code: string; message: string };
}

describe('Rate Limiting Integration', () => {
  let app: ReturnType<typeof createTestApp>;
  let request: ReturnType<typeof supertest>;

  beforeEach(() => {
    app = createTestApp();
    request = supertest(app);
  });

  describe('Chat Rate Limiting', () => {
    it('should include rate limit headers in responses', async () => {
      const headers = getSignedHeaders('GET', '/api/v1/chat/quota', TEST_USERS.user);

      const res = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature']);

      expect(res.headers).toHaveProperty('ratelimit-limit');
      expect(res.headers).toHaveProperty('ratelimit-remaining');
      expect(res.headers).toHaveProperty('ratelimit-reset');
    });

    it('should enforce rate limits after exceeding threshold', async () => {
      const limit = 30;
      const responses = [];

      for (let i = 0; i <= limit; i++) {
        const headers = getSignedHeaders('GET', '/api/v1/chat/quota', TEST_USERS.user);
        const res = await request
          .get('/api/v1/chat/quota')
          .set('Authorization', headers.Authorization)
          .set('X-Timestamp', headers['X-Timestamp'])
          .set('X-Signature', headers['X-Signature']);
        responses.push(res);
      }

      const lastResponse = responses[responses.length - 1];
      const body = lastResponse.body as ErrorBody;
      expect(lastResponse.status).toBe(429);
      expect(body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('Subscription Rate Limiting', () => {
    it('should include rate limit headers for subscription endpoints', async () => {
      const headers = getSignedHeaders('GET', '/api/v1/subscriptions', TEST_USERS.user);

      const res = await request
        .get('/api/v1/subscriptions')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature']);

      expect(res.headers).toHaveProperty('ratelimit-limit');
      expect(res.headers).toHaveProperty('ratelimit-remaining');
    });

    it('should enforce rate limits on subscription endpoints', async () => {
      const limit = 20;
      const responses = [];

      for (let i = 0; i <= limit; i++) {
        const headers = getSignedHeaders('GET', '/api/v1/subscriptions', TEST_USERS.user);
        const res = await request
          .get('/api/v1/subscriptions')
          .set('Authorization', headers.Authorization)
          .set('X-Timestamp', headers['X-Timestamp'])
          .set('X-Signature', headers['X-Signature']);
        responses.push(res);
      }

      const lastResponse = responses[responses.length - 1];
      const body = lastResponse.body as ErrorBody;
      expect(lastResponse.status).toBe(429);
      expect(body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('Different Rate Limits per Endpoint Type', () => {
    it('should have different limits for chat vs subscription endpoints', async () => {
      const chatHeaders = getSignedHeaders('GET', '/api/v1/chat/quota', TEST_USERS.user);
      const subHeaders = getSignedHeaders('GET', '/api/v1/subscriptions', TEST_USERS.user);

      const chatRes = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', chatHeaders.Authorization)
        .set('X-Timestamp', chatHeaders['X-Timestamp'])
        .set('X-Signature', chatHeaders['X-Signature']);

      const subRes = await request
        .get('/api/v1/subscriptions')
        .set('Authorization', subHeaders.Authorization)
        .set('X-Timestamp', subHeaders['X-Timestamp'])
        .set('X-Signature', subHeaders['X-Signature']);

      const chatLimit = Number(chatRes.headers['ratelimit-limit']);
      const subLimit = Number(subRes.headers['ratelimit-limit']);

      expect(chatLimit).toBe(30);
      expect(subLimit).toBe(20);
    });
  });

  describe('Rate Limit Structured Error Response', () => {
    it('should return structured JSON when rate limited', async () => {
      const limit = 30;

      for (let i = 0; i <= limit; i++) {
        const headers = getSignedHeaders('GET', '/api/v1/chat/quota', TEST_USERS.user);
        await request
          .get('/api/v1/chat/quota')
          .set('Authorization', headers.Authorization)
          .set('X-Timestamp', headers['X-Timestamp'])
          .set('X-Signature', headers['X-Signature']);
      }

      const headers = getSignedHeaders('GET', '/api/v1/chat/quota', TEST_USERS.user);
      const res = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature']);

      const body = res.body as ErrorBody;
      expect(res.status).toBe(429);
      expect(body).toHaveProperty('success', false);
      expect(body).toHaveProperty('error');
      expect(body.error).toHaveProperty('code', 'RATE_LIMIT_EXCEEDED');
      expect(body.error).toHaveProperty('message');
    });
  });
});
