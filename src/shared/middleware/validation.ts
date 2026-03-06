import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import xss from 'xss';
import { ValidationError } from '../errors';

export function validate(schema: ZodSchema, source: 'body' | 'query' | 'params' = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const data: unknown = req[source];
      const sanitized: unknown = deepSanitize(data);
      const parsed: unknown = schema.parse(sanitized);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-explicit-any
      req[source] = parsed as any;
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.errors.map((e) => ({
          path: e.path.join('.'),
          message: e.message,
        }));
        next(new ValidationError('Request validation failed', details));
      } else {
        next(err);
      }
    }
  };
}

function deepSanitize(obj: unknown): unknown {
  if (typeof obj === 'string') {
    return xss(obj.trim());
  }
  if (Array.isArray(obj)) {
    return obj.map(deepSanitize);
  }
  if (obj !== null && typeof obj === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      sanitized[xss(key)] = deepSanitize(value);
    }
    return sanitized;
  }
  return obj;
}
