import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/db';

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretjwtkey';

// Extend Express Request with our custom user field, separate from Passport's req.user
export interface AuthRequest extends Request {
  authUser?: {
    userId: string;
    username: string;
  };
}

export const authenticateToken = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    res.status(401).json({ error: 'Access token missing' });
    return;
  }

  // 1. Try Custom JWT Auth
  try {
    const user = jwt.verify(token, JWT_SECRET) as { userId: string, username: string };
    req.authUser = user;
    return next();
  } catch (err) {
    // 2. If JWT fails, fallback to checking NextAuth Session in Database (for Social Logins)
    try {
      const session = await prisma.session.findUnique({
        where: { sessionToken: token },
        include: { user: true }
      });

      if (session && session.expires > new Date() && session.user) {
        req.authUser = {
          userId: session.user.id,
          username: session.user.username,
        };
        return next();
      }
    } catch (dbErr) {
      console.error('NextAuth Session check error:', dbErr);
    }
  }

  res.status(403).json({ error: 'Invalid or expired token' });
};
