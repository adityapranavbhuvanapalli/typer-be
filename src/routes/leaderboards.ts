import { Router, Request, Response } from 'express';
import prisma from '../lib/db';
import { cache, CacheKey, TTL } from '../lib/cache';

const router = Router();

router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const pageSize = parseInt(req.query.pageSize as string) || 25;
    const skip = (page - 1) * pageSize;
    const sortBy = (req.query.sort as string) || 'topWpm';
    const key = CacheKey.leaderboard(sortBy, page, pageSize);

    const cached = cache.get(key);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    let orderBy: any = { topWpm: 'desc' };
    if (sortBy === 'averageWpm') orderBy = { averageWpm: 'desc' };
    else if (sortBy === 'totalCompleted') orderBy = { totalCompleted: 'desc' };
    else if (sortBy === 'longestStreak') orderBy = { longestStreak: 'desc' };

    const where = { totalCompleted: { gt: 0 } };

    const [users, totalCount] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy,
        skip,
        take: pageSize,
        select: {
          id: true,
          username: true,
          firstName: true,
          lastName: true,
          image: true,
          topWpm: true,
          averageWpm: true,
          totalCompleted: true,
          currentStreak: true,
          longestStreak: true,
        }
      }),
      prisma.user.count({ where })
    ]);

    const formattedUsers = users.map(u => ({
      ...u,
      name: (u.firstName || u.lastName) ? `${u.firstName || ''} ${u.lastName || ''}`.trim() : null,
    }));

    const payload = {
      data: formattedUsers,
      meta: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) }
    };

    cache.set(key, payload, TTL.LEADERBOARD);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (error) {
    console.error('Fetch leaderboards error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
