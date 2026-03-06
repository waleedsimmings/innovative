import { Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedRequest } from '../types';

export function requestIdMiddleware(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const headerVal = req.headers['x-request-id'];
  req.requestId = (Array.isArray(headerVal) ? headerVal[0] : headerVal) || uuidv4();
  next();
}
