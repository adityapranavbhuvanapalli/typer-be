import { Router, Response } from 'express';
import prisma from '../lib/db';
import { authenticateToken, AuthRequest } from '../middleware/auth';
import { cache, CacheKey } from '../lib/cache';

const router = Router();

// Streak logic helper
function getEffectiveStreak(currentStreak: number, lastDailyDate: Date | null): number {
  if (!lastDailyDate) return 0;
  
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const lastDaily = new Date(lastDailyDate);
  const lastDailyUtc = new Date(Date.UTC(lastDaily.getUTCFullYear(), lastDaily.getUTCMonth(), lastDaily.getUTCDate()));
  
  const diffTime = Math.abs(today.getTime() - lastDailyUtc.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays <= 1) {
    return currentStreak;
  }
  
  return 0;
}

router.post('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const tokenUserId = req.authUser?.userId;
    const { userId, challengeId, wpm, accuracy, timeSeconds } = req.body;

    if (!tokenUserId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    // userId must be provided in the body (it is the FK) and must match the token
    if (!userId) {
      res.status(400).json({ error: 'userId is required' });
      return;
    }

    if (userId !== tokenUserId) {
      res.status(403).json({ error: 'userId in body does not match authenticated user' });
      return;
    }

    if (!challengeId || typeof wpm !== 'number' || typeof accuracy !== 'number' || typeof timeSeconds !== 'number') {
      res.status(400).json({ error: 'Missing required fields or invalid types: challengeId, wpm, accuracy, timeSeconds' });
      return;
    }

    // 1. Record the attempt
    await prisma.attempt.create({
      data: {
        userId,
        challengeId,
        wpm,
        accuracy,
        timeSeconds,
      }
    });

    // 2. Use SQL aggregates instead of fetching all attempts in memory
    const [aggregates, user, challenge] = await Promise.all([
      prisma.attempt.aggregate({
        where: { userId },
        _avg: { wpm: true },
        _max: { wpm: true },
        _count: { id: true },
      }),
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.challenge.findUnique({ where: { id: challengeId }, select: { isDaily: true } }),
    ]);

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const topWpm = aggregates._max.wpm ?? 0;
    const averageWpm = aggregates._avg.wpm ?? 0;
    const totalCompleted = aggregates._count.id;

    // 3. Handle Daily Challenge streak logic
    let newCurrentStreak = user.currentStreak;
    let newLongestStreak = user.longestStreak;
    let newLastDailyDate = user.lastDailyDate;

    if (challenge?.isDaily) {
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];
      const lastDailyStr = user.lastDailyDate ? new Date(user.lastDailyDate).toISOString().split('T')[0] : null;

      if (lastDailyStr !== todayStr) {
        const baseStreak = getEffectiveStreak(user.currentStreak, user.lastDailyDate);
        newCurrentStreak = baseStreak + 1;
        newLastDailyDate = new Date(todayStr + "T00:00:00.000Z");
        if (newCurrentStreak > newLongestStreak) {
          newLongestStreak = newCurrentStreak;
        }
      }
    }

    // 4. Update user stats
    await prisma.user.update({
      where: { id: userId },
      data: {
        totalCompleted,
        averageWpm,
        topWpm,
        currentStreak: newCurrentStreak,
        longestStreak: newLongestStreak,
        lastDailyDate: newLastDailyDate,
      }
    });

    // 5. Invalidate caches that depend on user stats
    cache.delByPrefix('leaderboards:');
    cache.del(CacheKey.userProfile(user.username));

    res.status(201).json({ success: true });
  } catch (error) {
    console.error('Submit attempt error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
