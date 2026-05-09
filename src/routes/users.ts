import { Router, Request, Response } from 'express';
import prisma from '../lib/db';
import { authenticateToken, AuthRequest } from '../middleware/auth';
import { cache, CacheKey, TTL } from '../lib/cache';

const router = Router();

// GET /users/:username — public profile
router.get('/:username', async (req: Request, res: Response): Promise<void> => {
  try {
    const { username } = req.params;
    const key = CacheKey.userProfile(username as string);
    const cached = cache.get(key);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    const user = await prisma.user.findUnique({
      where: { username: username as string },
      select: {
        id: true,
        username: true,
        firstName: true,
        lastName: true,
        bio: true,
        location: true,
        website: true,
        github: true,
        linkedin: true,
        image: true,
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

    cache.set(key, user, TTL.USER_PROFILE);
    res.setHeader('X-Cache', 'MISS');
    res.json(user);
  } catch (error) {
    console.error('Fetch user profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /users/:id — update profile (auth required)
router.put('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    if (req.authUser?.userId !== id) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    let { firstName, lastName, username, bio, location, website, linkedin, github } = req.body;

    if (!firstName || !lastName || !username) {
      res.status(400).json({ error: 'First Name, Last Name, and Username are mandatory.' });
      return;
    }

    if (github) github = github.replace(/https?:\/\/(www\.)?github\.com\//, "").replace(/\/$/, "");
    if (linkedin) linkedin = linkedin.replace(/https?:\/\/(www\.)?linkedin\.com\/in\//, "").replace(/\/$/, "");

    const existing = await prisma.user.findFirst({ where: { username, NOT: { id } } });
    if (existing) {
      res.status(400).json({ error: 'Username is already taken.' });
      return;
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { firstName, lastName, username, bio: bio || null, location: location || null, website: website || null, linkedin: linkedin || null, github: github || null },
      select: { id: true, username: true, firstName: true, lastName: true }
    });

    // Invalidate user profile cache (by old username too, if changed)
    cache.delByPrefix('users:');

    res.json({ success: true, user: updatedUser });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
