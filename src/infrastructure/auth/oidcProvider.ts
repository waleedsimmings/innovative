import { createRemoteJWKSet, jwtVerify, JWTPayload } from 'jose';
import { config } from '../../config';
import { AuthenticationError } from '../../shared/errors';
import { logger } from '../../shared/logging';

export interface TokenPayload extends JWTPayload {
  sub: string;
  email?: string;
}

let cachedJWKS: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJWKS(): ReturnType<typeof createRemoteJWKSet> {
  if (!cachedJWKS) {
    cachedJWKS = createRemoteJWKSet(new URL(config.auth.jwksUri));
  }
  return cachedJWKS;
}

export async function verifyAccessToken(token: string): Promise<TokenPayload> {
  try {
    const { payload } = await jwtVerify(token, getJWKS(), {
      issuer: config.auth.issuer,
      audience: config.auth.audience,
    });

    if (!payload.sub) {
      throw new AuthenticationError('Token missing subject claim');
    }

    return payload as TokenPayload;
  } catch (err) {
    if (err instanceof AuthenticationError) throw err;

    logger.warn('Token verification failed', {
      error: err instanceof Error ? err.message : 'Unknown error',
    });
    throw new AuthenticationError('Invalid or expired access token');
  }
}

export function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader) {
    throw new AuthenticationError('Authorization header required');
  }

  const parts = authorizationHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    throw new AuthenticationError('Invalid authorization format. Expected: Bearer <token>');
  }

  return parts[1];
}

export function resetJWKSCache(): void {
  cachedJWKS = null;
}
