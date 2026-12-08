import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { prisma } from '../db';
import { AppError, forbidden } from '../lib/errors';

export interface AuthUser {
  id: string;
  email: string;
  role: 'OWNER' | 'STYLIST';
  stylistId: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(user: AuthUser): string {
  return jwt.sign({ email: user.email, role: user.role, stylistId: user.stylistId }, config.JWT_SECRET, {
    subject: user.id,
    expiresIn: config.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new AppError(401, 'unauthorized', 'Please log in to continue');
  try {
    const payload = jwt.verify(header.slice(7), config.JWT_SECRET) as jwt.JwtPayload & Omit<AuthUser, 'id'>;
    req.user = { id: payload.sub!, email: payload.email, role: payload.role, stylistId: payload.stylistId ?? null };
  } catch {
    throw new AppError(401, 'session_expired', 'Your session has expired. Please log in again.');
  }
  // A removed stylist's login is deleted, so their unexpired tokens stop working too
  if (req.user.role === 'STYLIST' && !(await prisma.user.findUnique({ where: { id: req.user.id }, select: { id: true } }))) {
    throw new AppError(401, 'session_expired', 'Your session has expired. Please log in again.');
  }
  next();
}

export function requireOwner<P>(req: Request<P>, _res: Response, next: NextFunction) {
  if (req.user?.role !== 'OWNER') throw forbidden('Only the salon owner can do this');
  next();
}

/** Stylists only see their own column; owners see everyone */
export function stylistScope(req: Request, requested?: string): string | undefined {
  if (req.user?.role === 'STYLIST') return req.user.stylistId ?? '__none__';
  return requested;
}

export function assertCanTouchStylist(req: Request, stylistId: string) {
  if (req.user?.role === 'STYLIST' && req.user.stylistId !== stylistId) {
    throw forbidden('You can only manage your own appointments');
  }
}
