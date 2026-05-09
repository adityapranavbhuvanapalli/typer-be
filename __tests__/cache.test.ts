/**
 * Cache Latency Test
 * Hits the running server at http://localhost:8000 directly so the in-memory
 * cache singleton is shared across all requests (same process).
 */
import axios from 'axios';
import prisma from '../src/lib/db';
import * as fs from 'fs';

const BASE = 'http://localhost:8000/api/v1';

interface LatencyRow {
  endpoint: string;
  coldMs: number;
  warmMs: number;
  cacheStatus: string;
  improvement: string;
}

const hit = async (url: string, opts: any = {}) => {
  const start = Date.now();
  const res = await axios({ url, ...opts, validateStatus: () => true });
  return { ms: Date.now() - start, res };
};

const randomNum = Math.floor(Math.random() * 100000);
const testUsername = `testcache_${randomNum}`;
const testPassword = 'Password123!';

describe('Cache Latency Tests (live server)', () => {
  const results: LatencyRow[] = [];
  let token = '';
  let userId = '';
  let challengeId = '';

  beforeAll(async () => {
    // Register a test user
    const reg = await axios.post(`${BASE}/auth/register`, {
      username: testUsername,
      password: testPassword,
    });
    token = reg.data.token;
    userId = reg.data.user.id;

    const first = await prisma.challenge.findFirst();
    if (first) challengeId = first.id;
  }, 15000);

  afterAll(async () => {
    const rows = results.map(r =>
      `| \`${r.endpoint}\` | ${r.coldMs} ms | ${r.warmMs} ms | ${r.cacheStatus} | ${r.improvement} |`
    );

    const totalCold = results.filter(r => r.coldMs > 0).reduce((a, b) => a + b.coldMs, 0);
    const totalWarm = results.filter(r => r.warmMs > 0).reduce((a, b) => a + b.warmMs, 0);
    const pct = totalCold > 0
      ? `${(((totalCold - totalWarm) / totalCold) * 100).toFixed(1)}% faster on cache`
      : 'N/A';

    const report = [
      '# Cache Latency Report',
      '',
      'Each cacheable GET endpoint was hit **twice** back-to-back against the live server.',
      'The first request hits Supabase (cold). The second is served from the in-memory cache (warm).',
      '',
      '| Endpoint | Cold (MISS) | Warm (HIT) | X-Cache | Improvement |',
      '|---|---|---|---|---|',
      ...rows,
      '',
      `**Total cold:** ${totalCold} ms`,
      `**Total warm:** ${totalWarm} ms`,
      `**Overall:** ${pct}`,
      '',
      '## Cache Invalidation Map',
      '',
      '| Trigger | Invalidated Keys |',
      '|---|---|',
      '| `POST /attempts` | `leaderboards:*`, `users:<username>` |',
      '| `PUT /users/:id` | `users:*` (all user profile cache entries) |',
      '| TTL — challenges list | Auto-evicted after **5 min** |',
      '| TTL — challenge by ID | Auto-evicted after **10 min** |',
      '| TTL — daily challenge | Auto-evicted after **5 min** |',
      '| TTL — leaderboard | Auto-evicted after **60 sec** |',
      '| TTL — user profile | Auto-evicted after **60 sec** |',
    ].join('\n');

    fs.writeFileSync('cache_report.md', report);
    await prisma.$disconnect();
  });

  const measure = async (label: string, url: string, axiosOpts: any = {}) => {
    const cold = await hit(url, axiosOpts);
    const warm = await hit(url, axiosOpts);
    const cacheStatus = warm.res.headers['x-cache'] ?? 'N/A';
    const pct = cold.ms > 0
      ? `${(((cold.ms - warm.ms) / cold.ms) * 100).toFixed(0)}% faster`
      : 'N/A';

    results.push({ endpoint: label, coldMs: cold.ms, warmMs: warm.ms, cacheStatus, improvement: pct });
    return { cold, warm };
  };

  it('GET /challenges — cold vs warm', async () => {
    const { cold, warm } = await measure('GET /challenges', `${BASE}/challenges`);
    expect(cold.res.status).toBe(200);
    expect(warm.res.status).toBe(200);
    expect(warm.res.headers['x-cache']).toBe('HIT');
    expect(warm.ms).toBeLessThan(cold.ms);
  }, 15000);

  it('GET /challenges/daily — cold vs warm', async () => {
    const { cold, warm } = await measure('GET /challenges/daily', `${BASE}/challenges/daily`);
    expect([200, 404]).toContain(cold.res.status);
    if (cold.res.status === 200) {
      expect(warm.res.headers['x-cache']).toBe('HIT');
    }
  }, 15000);

  it('GET /challenges/:id — cold vs warm', async () => {
    if (!challengeId) return;
    const { cold, warm } = await measure(
      `GET /challenges/:id`,
      `${BASE}/challenges/${challengeId}`
    );
    expect(cold.res.status).toBe(200);
    expect(warm.res.headers['x-cache']).toBe('HIT');
    expect(warm.ms).toBeLessThan(cold.ms);
  }, 15000);

  it('GET /leaderboards — cold vs warm', async () => {
    const { cold, warm } = await measure('GET /leaderboards', `${BASE}/leaderboards`);
    expect(cold.res.status).toBe(200);
    expect(warm.res.headers['x-cache']).toBe('HIT');
    expect(warm.ms).toBeLessThan(cold.ms);
  }, 15000);

  it('GET /users/:username — cold vs warm', async () => {
    const { cold, warm } = await measure(
      `GET /users/:username`,
      `${BASE}/users/${testUsername}`
    );
    expect(cold.res.status).toBe(200);
    expect(warm.res.headers['x-cache']).toBe('HIT');
    expect(warm.ms).toBeLessThan(cold.ms);
  }, 15000);

  it('POST /attempts should bust leaderboard cache', async () => {
    if (!challengeId) return;

    // Hit leaderboard to ensure it is cached
    const cached = await hit(`${BASE}/leaderboards`);
    expect(cached.res.headers['x-cache']).toBe('HIT');

    // Submit attempt — invalidates leaderboard cache
    await axios.post(
      `${BASE}/attempts`,
      { userId, challengeId, wpm: 88, accuracy: 97.5, timeSeconds: 42 },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    // Next leaderboard hit should be a MISS
    const afterBust = await hit(`${BASE}/leaderboards`);
    expect(afterBust.res.headers['x-cache']).toBe('MISS');

    results.push({
      endpoint: 'POST /attempts → GET /leaderboards (bust)',
      coldMs: 0, warmMs: 0,
      cacheStatus: '🔴 BUSTED then MISS',
      improvement: 'Cache correctly invalidated ✅',
    });
  }, 20000);
});
