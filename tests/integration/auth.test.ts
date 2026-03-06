import supertest from 'supertest';
import { createTestApp } from '../setup';
import {
  TEST_USERS,
  generateMockToken,
  generateExpiredToken,
  getSignedHeaders,
  generateRequestSignature,
} from '../mocks/authProvider';

interface ErrorBody {
  success: boolean;
  error: { code: string; message: string };
}

const app = createTestApp();
const request = supertest(app);

describe('Authentication Integration', () => {
  describe('Missing Authorization', () => {
    it('should reject requests without Authorization header', async () => {
      const timestamp = Date.now().toString();
      const signature = generateRequestSignature('POST', '/api/v1/chat/ask', timestamp, {
        question: 'Hello',
      });

      const res = await request
        .post('/api/v1/chat/ask')
        .set('Content-Type', 'application/json')
        .set('X-Timestamp', timestamp)
        .set('X-Signature', signature)
        .send({ question: 'Hello' });

      const body = res.body as ErrorBody;
      expect(res.status).toBe(401);
      expect(body.success).toBe(false);
      expect(body.error.code).toBe('AUTHENTICATION_ERROR');
    });

    it('should reject requests with malformed Authorization header', async () => {
      const timestamp = Date.now().toString();
      const signature = generateRequestSignature('POST', '/api/v1/chat/ask', timestamp, {
        question: 'Hello',
      });

      const res = await request
        .post('/api/v1/chat/ask')
        .set('Content-Type', 'application/json')
        .set('Authorization', 'InvalidFormat token123')
        .set('X-Timestamp', timestamp)
        .set('X-Signature', signature)
        .send({ question: 'Hello' });

      expect(res.status).toBe(401);
    });

    it('should reject requests with invalid token format', async () => {
      const timestamp = Date.now().toString();
      const signature = generateRequestSignature('POST', '/api/v1/chat/ask', timestamp, {
        question: 'Hello',
      });

      const res = await request
        .post('/api/v1/chat/ask')
        .set('Content-Type', 'application/json')
        .set('Authorization', 'Bearer not-a-valid-jwt')
        .set('X-Timestamp', timestamp)
        .set('X-Signature', signature)
        .send({ question: 'Hello' });

      expect(res.status).toBe(401);
    });
  });

  describe('Expired Token', () => {
    it('should reject expired tokens', async () => {
      const expiredToken = generateExpiredToken(TEST_USERS.user);
      const timestamp = Date.now().toString();
      const signature = generateRequestSignature('POST', '/api/v1/chat/ask', timestamp, {
        question: 'Hello',
      });

      const res = await request
        .post('/api/v1/chat/ask')
        .set('Content-Type', 'application/json')
        .set('Authorization', `Bearer ${expiredToken}`)
        .set('X-Timestamp', timestamp)
        .set('X-Signature', signature)
        .send({ question: 'Hello' });

      const body = res.body as ErrorBody;
      expect(res.status).toBe(401);
      expect(body.error.code).toBe('AUTHENTICATION_ERROR');
    });
  });

  describe('Invalid Issuer/Audience', () => {
    it('should reject token with wrong issuer', async () => {
      const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString(
        'base64url',
      );
      const payload = Buffer.from(
        JSON.stringify({
          sub: TEST_USERS.user.externalId,
          email: TEST_USERS.user.email,
          iss: 'https://wrong-issuer.com/',
          aud: 'https://api.innovative.com',
          exp: Math.floor(Date.now() / 1000) + 3600,
          iat: Math.floor(Date.now() / 1000),
        }),
      ).toString('base64url');
      const badToken = `${header}.${payload}.mock-signature`;

      const timestamp = Date.now().toString();
      const signature = generateRequestSignature('GET', '/api/v1/chat/quota', timestamp);

      const res = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', `Bearer ${badToken}`)
        .set('X-Timestamp', timestamp)
        .set('X-Signature', signature);

      expect(res.status).toBe(401);
    });
  });

  describe('Valid Authentication', () => {
    it('should accept valid token with proper signature', async () => {
      const headers = getSignedHeaders('GET', '/api/v1/chat/quota', TEST_USERS.user);

      const res = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', headers.Authorization)
        .set('X-Timestamp', headers['X-Timestamp'])
        .set('X-Signature', headers['X-Signature']);

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });

  describe('Request Signing', () => {
    it('should reject requests without X-Signature header', async () => {
      const token = generateMockToken(TEST_USERS.user);

      const res = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Timestamp', Date.now().toString());

      const body = res.body as ErrorBody;
      expect(res.status).toBe(401);
      expect(body.error.code).toBe('INVALID_SIGNATURE');
    });

    it('should reject requests without X-Timestamp header', async () => {
      const token = generateMockToken(TEST_USERS.user);

      const res = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Signature', 'some-signature');

      const body = res.body as ErrorBody;
      expect(res.status).toBe(401);
      expect(body.error.code).toBe('INVALID_SIGNATURE');
    });

    it('should reject requests with stale timestamp (replay attack protection)', async () => {
      const token = generateMockToken(TEST_USERS.user);
      const staleTimestamp = (Date.now() - 600_000).toString();
      const signature = generateRequestSignature('GET', '/api/v1/chat/quota', staleTimestamp);

      const res = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Timestamp', staleTimestamp)
        .set('X-Signature', signature);

      const body = res.body as ErrorBody;
      expect(res.status).toBe(401);
      expect(body.error.code).toBe('INVALID_SIGNATURE');
    });

    it('should reject requests with tampered signature', async () => {
      const token = generateMockToken(TEST_USERS.user);
      const timestamp = Date.now().toString();

      const res = await request
        .get('/api/v1/chat/quota')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Timestamp', timestamp)
        .set('X-Signature', 'a'.repeat(64));

      expect(res.status).toBe(401);
    });
  });

  describe('404 Handling', () => {
    it('should return structured 404 for unknown routes', async () => {
      const res = await request.get('/api/v1/nonexistent');

      const body = res.body as ErrorBody;
      expect(res.status).toBe(404);
      expect(body.success).toBe(false);
      expect(body.error.code).toBe('NOT_FOUND');
    });
  });
});
