import { Router, Request, Response } from 'express';
import prisma from '../lib/db';
import { cache, CacheKey, TTL } from '../lib/cache';

const router = Router();

// GET /challenges?page=1&pageSize=25
router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const pageSize = parseInt(req.query.pageSize as string) || 25;
    const skip = (page - 1) * pageSize;
    const key = CacheKey.challengesList(page, pageSize);

    const cached = cache.get(key);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    const [challenges, totalCount] = await Promise.all([
      prisma.challenge.findMany({ orderBy: { serialNo: 'asc' }, skip, take: pageSize }),
      prisma.challenge.count()
    ]);

    const payload = {
      data: challenges,
      meta: { page, pageSize, totalCount, totalPages: Math.ceil(totalCount / pageSize) }
    };

    cache.set(key, payload, TTL.CHALLENGES_LIST);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (error) {
    console.error('Fetch challenges error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /challenges/daily — must be registered before /:id
router.get('/daily', async (req: Request, res: Response): Promise<void> => {
  try {
    const key = CacheKey.challengeDaily();
    const cached = cache.get(key);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    const dailyChallenge = await prisma.challenge.findFirst({ where: { isDaily: true } });
    if (!dailyChallenge) {
      res.status(404).json({ error: 'No daily challenge found' });
      return;
    }

    cache.set(key, dailyChallenge, TTL.CHALLENGE_DAILY);
    res.setHeader('X-Cache', 'MISS');
    res.json(dailyChallenge);
  } catch (error) {
    console.error('Fetch daily challenge error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /challenges/:id
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const key = CacheKey.challengeById(id as string);
    const cached = cache.get(key);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    const challenge = await prisma.challenge.findUnique({ where: { id: id as string } });
    if (!challenge) {
      res.status(404).json({ error: 'Challenge not found' });
      return;
    }

    cache.set(key, challenge, TTL.CHALLENGE_BY_ID);
    res.setHeader('X-Cache', 'MISS');
    res.json(challenge);
  } catch (error) {
    console.error('Fetch challenge error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
