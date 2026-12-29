import { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthRequest, AuthUser, Role } from '../types';

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined;
  if (!token) { res.status(401).json({ message: 'Chưa đăng nhập.' }); return; }
  try {
    const payload = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
      audience: env.jwtAudience,
      issuer: env.jwtIssuer,
    });
    if (!isAuthUser(payload)) throw new Error('Invalid token payload');
    req.user = payload;
    next();
  }
  catch { res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn.' }); }
}

function isAuthUser(value: string | jwt.JwtPayload): value is AuthUser {
  if (typeof value !== 'object' || value === null) return false;
  return typeof value.id === 'string'
    && typeof value.username === 'string'
    && (value.role === 'ADMIN' || value.role === 'FARMER' || value.role === 'PACKAGER' || value.role === 'LOGISTICS');
}

export function authorize(...roles: Role[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) { res.status(403).json({ message: 'Bạn không có quyền thực hiện thao tác này.' }); return; }
    next();
  };
}
