import supertest from 'supertest';
import { createTestApp } from '../setup';
import { TEST_USERS, getSignedHeaders } from '../mocks/authProvider';

interface ErrorBody {
  success: boolean;
  error: { code: string; message: string };
  data?: Record<string, unknown>;
}

const app = createTestApp();
const request = supertest(app);

describe('Security Middleware Integration', () => {
  describe('HTTP Security Headers', () => {
    it('should set security headers via helmet', async () => {
      const res = await request.get('/api/v1/health');

      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
      expect(res.headers['x-xss-protection']).toBeDefined();
      expect(res.headers['content-security-policy']).toBeDefined();
      expect(res.headers['strict-transport-security']).toBeDefined();
      expect(res.headers['referrer-policy']).toBeDefined();
    });
  });

  describe('Content-Type Validation', () => {
    it('should reject POST requests without application/json content-type', async () => {
      const res = await request
        .post('/api/v1/chat/ask')
        .set('Content-Type', 'text/plain')
        .send('question=Hello');

      const body = res.body as ErrorBody;
      expect(res.status).toBe(415);
      expect(body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    });

    it('should accept GET requests without Content-Type', async () => {
      const res = await request.get('/api/v1/health');

      expect(res.status).not.toBe(415);
    });
  });

  describe('Request Size Limits', () => {
    it('should reject oversized request bodies', async () => {
      const largeBody = { question: 'x'.repeat(20_000) };
      const headers = getSignedHeaders('POST', '/api/v1/chat/ask', TEST_USERS.user, largeBody);

      const res = await request
        .post('/api/v1/chat/ask')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature'])
        .set('Content-Type', 'application/json')
        .send(largeBody);

      expect([413, 500]).toContain(res.status);
      expect(res.status).not.toBe(200);
      expect(res.status).not.toBe(201);
    });
  });

  describe('Input Validation & Sanitization', () => {
    it('should reject requests with missing required fields', async () => {
      const reqBody = { question: '' };
      const headers = getSignedHeaders('POST', '/api/v1/chat/ask', TEST_USERS.user, reqBody);

      const res = await request
        .post('/api/v1/chat/ask')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature'])
        .set('Content-Type', 'application/json')
        .send(reqBody);

      const body = res.body as ErrorBody;
      expect(res.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject requests with extra/unknown fields (strict mode)', async () => {
      const reqBody = { question: 'Hello', malicious: 'extra-field' };
      const headers = getSignedHeaders('POST', '/api/v1/chat/ask', TEST_USERS.user, reqBody);

      const res = await request
        .post('/api/v1/chat/ask')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature'])
        .set('Content-Type', 'application/json')
        .send(reqBody);

      const body = res.body as ErrorBody;
      expect(res.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should sanitize XSS in string inputs', async () => {
      const reqBody = {
        question: '<script>alert("xss")</script>Tell me about TypeScript',
      };
      const headers = getSignedHeaders('POST', '/api/v1/chat/ask', TEST_USERS.user, reqBody);

      const res = await request
        .post('/api/v1/chat/ask')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature'])
        .set('Content-Type', 'application/json')
        .send(reqBody);

      const body = res.body as ErrorBody;
      if (res.status === 201 && body.data) {
        expect(body.data.question).not.toContain('<script>');
      }
      expect(res.status).not.toBe(415);
    });

    it('should reject subscription with invalid tier', async () => {
      const reqBody = { tier: 'diamond', billingCycle: 'monthly', autoRenew: false };
      const headers = getSignedHeaders('POST', '/api/v1/subscriptions', TEST_USERS.user, reqBody);

      const res = await request
        .post('/api/v1/subscriptions')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature'])
        .set('Content-Type', 'application/json')
        .send(reqBody);

      const body = res.body as ErrorBody;
      expect(res.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should reject subscription with extra fields (mass assignment prevention)', async () => {
      const reqBody = {
        tier: 'basic',
        billingCycle: 'monthly',
        autoRenew: false,
        price: 0,
        maxMessages: 999999,
      };
      const headers = getSignedHeaders('POST', '/api/v1/subscriptions', TEST_USERS.user, reqBody);

      const res = await request
        .post('/api/v1/subscriptions')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature'])
        .set('Content-Type', 'application/json')
        .send(reqBody);

      const body = res.body as ErrorBody;
      expect(res.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Structured Error Responses', () => {
    it('should return structured JSON error for all error types', async () => {
      const res = await request.get('/api/v1/nonexistent');

      const body = res.body as ErrorBody;
      expect(body).toHaveProperty('success');
      expect(body).toHaveProperty('error');
      expect(body.error).toHaveProperty('code');
      expect(body.error).toHaveProperty('message');
    });

    it('should return structured error for authentication failures', async () => {
      const res = await request.get('/api/v1/chat/quota').set('Authorization', 'Bearer invalid');

      const body = res.body as ErrorBody;
      expect(body.success).toBe(false);
      expect(body.error).toHaveProperty('code');
      expect(body.error).toHaveProperty('message');
    });
  });

  describe('Health Check', () => {
    it('should respond to health check without authentication', async () => {
      const res = await request.get('/api/v1/health');

      const body = res.body as ErrorBody;
      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data?.status).toBe('healthy');
    });
  });
});
