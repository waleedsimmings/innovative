import crypto from 'crypto';
import { Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedRequest, UserRole } from '../../src/shared/types';

/**
 * Mock authentication provider for testing.
 * Replaces the real OIDC verification with deterministic test behavior.
 * Auth is mocked, not bypassed: the middleware still runs and validates
 * token format, issuer, audience, expiry against mock data.
 */

export interface MockUser {
  id: string;
  externalId: string;
  email: string;
  role: UserRole;
}

export const TEST_USERS: Record<string, MockUser> = {
  user: {
    id: uuidv4(),
    externalId: 'auth0|test-user-001',
    email: 'testuser@example.com',
    role: UserRole.USER,
  },
  admin: {
    id: uuidv4(),
    externalId: 'auth0|test-admin-001',
    email: 'admin@example.com',
    role: UserRole.ADMIN,
  },
  user2: {
    id: uuidv4(),
    externalId: 'auth0|test-user-002',
    email: 'testuser2@example.com',
    role: UserRole.USER,
  },
};

const MOCK_SIGNING_SECRET = 'test-signing-secret-for-hmac-verification';

export function generateMockToken(user: MockUser): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.externalId,
      email: user.email,
      iss: 'https://test.auth0.com/',
      aud: 'https://api.innovative.com',
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
    }),
  ).toString('base64url');
  return `${header}.${payload}.mock-signature`;
}

export function generateExpiredToken(user: MockUser): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.externalId,
      email: user.email,
      iss: 'https://test.auth0.com/',
      aud: 'https://api.innovative.com',
      exp: Math.floor(Date.now() / 1000) - 3600,
      iat: Math.floor(Date.now() / 1000) - 7200,
    }),
  ).toString('base64url');
  return `${header}.${payload}.mock-signature`;
}

export function generateRequestSignature(
  method: string,
  path: string,
  timestamp: string,
  body?: object,
): string {
  const bodyStr = body ? JSON.stringify(body) : '';
  const payload = `${method}${path}${timestamp}${bodyStr}`;
  return crypto.createHmac('sha256', MOCK_SIGNING_SECRET).update(payload).digest('hex');
}

export function getSignedHeaders(
  method: string,
  path: string,
  user: MockUser,
  body?: object,
): Record<string, string> {
  const timestamp = Date.now().toString();
  const signature = generateRequestSignature(method, path, timestamp, body);
  const token = generateMockToken(user);

  return {
    Authorization: `Bearer ${token}`,
    'X-Timestamp': timestamp,
    'X-Signature': signature,
    'Content-Type': 'application/json',
  };
}

/**
 * Mock authentication middleware. Validates token format, issuer, audience, expiry.
 * Maps external ID to a known test user. This is a mock, not a bypass.
 */
export function mockAuthenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: { code: 'AUTHENTICATION_ERROR', message: 'Authorization header required' },
    });
    return;
  }

  const token = authHeader.split(' ')[1];
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid token format');
    }

    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString()) as {
      sub?: string;
      exp?: number;
      iss?: string;
      aud?: string;
    };

    if (!payload.sub) {
      throw new Error('Token missing subject');
    }

    if (payload.exp && payload.exp < Date.now() / 1000) {
      throw new Error('Token expired');
    }

    if (payload.iss !== 'https://test.auth0.com/') {
      throw new Error('Invalid issuer');
    }

    if (payload.aud !== 'https://api.innovative.com') {
      throw new Error('Invalid audience');
    }

    const matchedUser = Object.values(TEST_USERS).find((u) => u.externalId === payload.sub);
    if (!matchedUser) {
      throw new Error('Unknown user');
    }

    req.user = matchedUser;
    next();
  } catch (err) {
    res.status(401).json({
      success: false,
      error: {
        code: 'AUTHENTICATION_ERROR',
        message: err instanceof Error ? err.message : 'Authentication failed',
      },
    });
  }
}

export function mockVerifySignature(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const timestamp = req.headers['x-timestamp'] as string;
  const signature = req.headers['x-signature'] as string;

  if (!timestamp || !signature) {
    res.status(401).json({
      success: false,
      error: { code: 'INVALID_SIGNATURE', message: 'Missing X-Timestamp or X-Signature headers' },
    });
    return;
  }

  const requestTime = Number(timestamp);
  if (isNaN(requestTime) || Math.abs(Date.now() - requestTime) > 300_000) {
    res.status(401).json({
      success: false,
      error: { code: 'INVALID_SIGNATURE', message: 'Request timestamp outside acceptable range' },
    });
    return;
  }

  const body =
    req.body && Object.keys(req.body as object).length > 0 ? JSON.stringify(req.body) : '';
  const payload = `${req.method}${req.originalUrl}${timestamp}${body}`;
  const expected = crypto.createHmac('sha256', MOCK_SIGNING_SECRET).update(payload).digest('hex');

  try {
    const isValid = crypto.timingSafeEqual(
      Buffer.from(signature, 'hex'),
      Buffer.from(expected, 'hex'),
    );

    if (!isValid) {
      throw new Error('Mismatch');
    }
  } catch {
    res.status(401).json({
      success: false,
      error: { code: 'INVALID_SIGNATURE', message: 'Signature verification failed' },
    });
    return;
  }

  next();
}

export { MOCK_SIGNING_SECRET };
