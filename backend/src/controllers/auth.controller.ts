import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/user.model';
import { env } from '../config/env';

export async function login(req: Request, res: Response): Promise<void> {
  const { username, password } = req.body as { username?: string; password?: string };
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    res.status(400).json({ message: 'Vui lòng nhập username và password hợp lệ.' });
    return;
  }
  const user = await User.findOne({ username: username.toLowerCase() });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) { res.status(401).json({ message: 'Sai thông tin đăng nhập.' }); return; }
  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role, walletAddress: user.walletAddress },
    env.jwtSecret,
    {
      algorithm: 'HS256',
      audience: env.jwtAudience,
      issuer: env.jwtIssuer,
      expiresIn: env.jwtExpiresIn,
    } as jwt.SignOptions,
  );
  res.json({ token, user: { id: user.id, username: user.username, role: user.role, walletAddress: user.walletAddress } });
}
