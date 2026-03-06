import crypto from 'crypto';
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { RequestSignatureError } from '../errors';
import { config } from '../../config';

/**
 * HMAC-SHA256 request signing verification.
 * Clients must include:
 *   X-Timestamp: Unix timestamp (ms) of when the request was made
 *   X-Signature: HMAC-SHA256(secret, method + path + timestamp + body)
 *
 * This prevents token-only access and provides replay protection via timestamp tolerance.
 */
export function verifyRequestSignature(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  try {
    const timestamp = req.headers['x-timestamp'] as string | undefined;
    const signature = req.headers['x-signature'] as string | undefined;

    if (!timestamp || !signature) {
      throw new RequestSignatureError('Missing X-Timestamp or X-Signature headers');
    }

    const requestTime = Number(timestamp);
    if (isNaN(requestTime)) {
      throw new RequestSignatureError('Invalid X-Timestamp format');
    }

    const now = Date.now();
    if (Math.abs(now - requestTime) > config.security.signatureTimestampToleranceMs) {
      throw new RequestSignatureError('Request timestamp outside acceptable range');
    }

    const body = req.body ? JSON.stringify(req.body) : '';
    const payload = `${req.method}${req.originalUrl}${timestamp}${body}`;

    const expectedSignature = crypto
      .createHmac('sha256', config.security.requestSigningSecret)
      .update(payload)
      .digest('hex');

    const isValid = crypto.timingSafeEqual(
      Buffer.from(signature, 'hex'),
      Buffer.from(expectedSignature, 'hex'),
    );

    if (!isValid) {
      throw new RequestSignatureError('Signature verification failed');
    }

    next();
  } catch (err) {
    if (err instanceof RequestSignatureError) {
      next(err);
    } else {
      next(new RequestSignatureError('Signature verification failed'));
    }
  }
}
