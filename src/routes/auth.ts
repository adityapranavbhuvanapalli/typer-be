import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../lib/db';
import { authenticateToken, AuthRequest } from '../middleware/auth';
import passport from '../lib/passport';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'supersecretjwtkey';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

// Helper to issue a JWT for a DB user
const issueJwt = (user: { id: string; username: string }) =>
  jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });

router.post('/register', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, username, password, firstName, lastName } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { username },
          ...(email ? [{ email }] : [])
        ]
      }
    });

    if (existingUser) {
      res.status(400).json({ error: 'Username or email already exists' });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        username,
        email: email || null,
        password: hashedPassword,
        firstName: firstName || null,
        lastName: lastName || null,
      }
    });

    const token = issueJwt(user);
    res.status(201).json({ token, user: { id: user.id, username: user.username } });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { username } });

    if (!user || !user.password) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = issueJwt(user);
    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/me', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.authUser?.userId;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        firstName: true,
        lastName: true,
        bio: true,
        location: true,
        website: true,
        github: true,
        linkedin: true,
        averageWpm: true,
        topWpm: true,
        totalCompleted: true,
        currentStreak: true,
        longestStreak: true,
        createdAt: true,
      }
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.json({ user });
  } catch (error) {
    console.error('Me error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Google OAuth ────────────────────────────────────────────────────────────
// Step 1: Redirect user to Google
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'], session: false }));

// Step 2: Google redirects back here with a code
router.get(
  '/google/callback',
  passport.authenticate('google', { failureRedirect: `${FRONTEND_URL}/login?error=google_failed`, session: false }),
  (req: Request, res: Response) => {
    const user = req.user as { id: string; username: string };
    const token = issueJwt(user);
    // Redirect to the frontend with the JWT embedded in the URL
    res.redirect(`${FRONTEND_URL}/auth/callback?token=${token}`);
  }
);

// ─── GitHub OAuth ────────────────────────────────────────────────────────────
// Step 1: Redirect user to GitHub
router.get('/github', passport.authenticate('github', { scope: ['user:email'], session: false }));

// Step 2: GitHub redirects back here with a code
router.get(
  '/github/callback',
  passport.authenticate('github', { failureRedirect: `${FRONTEND_URL}/login?error=github_failed`, session: false }),
  (req: Request, res: Response) => {
    const user = req.user as { id: string; username: string };
    const token = issueJwt(user);
    res.redirect(`${FRONTEND_URL}/auth/callback?token=${token}`);
  }
);

export default router;

