import { Response, NextFunction } from 'express';
import { AuthenticatedRequest, UserRole } from '../types';
import { AuthenticationError, AuthorizationError } from '../errors';
import { verifyAccessToken, extractBearerToken } from '../../infrastructure/auth/oidcProvider';
import { getOrCreateUser } from '../../infrastructure/database/userSync';

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    const payload = await verifyAccessToken(token);

    const user = await getOrCreateUser(payload.sub, payload.email);
    req.user = user;

    next();
  } catch (err) {
    next(err instanceof AuthenticationError ? err : new AuthenticationError());
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AuthenticationError());
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AuthorizationError());
      return;
    }

    next();
  };
}
