import type { NextFunction, Request, Response } from 'express';
import { ApiError } from './error';
import { verifyAccessToken, type TokenPayload } from '../utils/tokens';
import type { UserRole } from '../models/User';

export interface AuthRequest extends Request {
  user?: TokenPayload;
}

/** Verifies the Bearer access token and attaches the user to the request. */
export function authenticate(req: AuthRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next(new ApiError(401, 'Login required'));
    return;
  }

  try {
    req.user = verifyAccessToken(header.slice('Bearer '.length));
    next();
  } catch {
    next(new ApiError(401, 'Session expired, please login again'));
  }
}

/** Role guard — backend permission check, not only frontend hiding. */
export function authorize(...roles: UserRole[]) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'Login required'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ApiError(403, 'You do not have permission for this action'));
      return;
    }
    next();
  };
}

/** The owner account whose data this request may access (data isolation). */
export function effectiveOwnerId(req: AuthRequest): string {
  if (!req.user) throw new ApiError(401, 'Login required');
  return req.user.role === 'owner' ? req.user.sub : (req.user.ownerId ?? req.user.sub);
}
