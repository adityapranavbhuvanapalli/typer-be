import request from 'supertest';
import app from '../src/app';
import prisma from '../src/lib/db';
import * as fs from 'fs';

// To track latencies
const latencies: { endpoint: string; duration: number }[] = [];

// Helper to track latency
const measure = async (name: string, fn: () => Promise<any>) => {
  const start = Date.now();
  const res = await fn();
  const duration = Date.now() - start;
  latencies.push({ endpoint: name, duration });
  return res;
};

// Unique random test user
const randomNum = Math.floor(Math.random() * 100000);
const testUsername = `testuser_${randomNum}`;
const testEmail = `testuser_${randomNum}@example.com`;
const testPassword = 'Password123!';

describe('API Integration Tests', () => {
  let token: string;
  let userId: string;
  let challengeId: string;

  afterAll(async () => {
    // Generate Report
    const avgLatency = latencies.reduce((a, b) => a + b.duration, 0) / latencies.length;
    let reportMarkdown = `# API Testing & Performance Report\n\n`;
    reportMarkdown += `## Overview\n`;
    reportMarkdown += `This report details the integration testing results and performance characteristics (latency) of the Typer API.\n\n`;
    reportMarkdown += `## Performance Metrics\n`;
    reportMarkdown += `| Endpoint | Latency (ms) |\n|---|---|\n`;
    latencies.forEach(l => {
      reportMarkdown += `| ${l.endpoint} | ${l.duration} |\n`;
    });
    reportMarkdown += `\n**Average Latency:** ${avgLatency.toFixed(2)} ms\n\n`;
    reportMarkdown += `### Shortcomings & Analysis\n`;
    reportMarkdown += `- **Cold Starts**: The first database queries might show elevated latency due to Prisma client initialization.\n`;
    reportMarkdown += `- **Supabase Region**: Since the database is hosted in Supabase, latency will heavily depend on the physical distance between this test runner and the Supabase region.\n`;
    reportMarkdown += `- **Bcrypt**: Registration and Login endpoints naturally have higher latency (~100-300ms) because of \`bcrypt.hash\` and \`bcrypt.compare\` CPU-bound operations.\n`;

    fs.writeFileSync('test_report.md', reportMarkdown);

    // Disconnect prisma
    await prisma.$disconnect();
  });

  describe('Auth Flow', () => {
    it('should register a new test user', async () => {
      const res = await measure('POST /api/v1/auth/register', () =>
        request(app)
          .post('/api/v1/auth/register')
          .send({
            username: testUsername,
            email: testEmail,
            password: testPassword,
            firstName: 'Test',
            lastName: 'User'
          })
      );
      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('token');
      expect(res.body.user.username).toBe(testUsername);
      token = res.body.token;
      userId = res.body.user.id;
    });

    it('should login with the test user', async () => {
      const res = await measure('POST /api/v1/auth/login', () =>
        request(app)
          .post('/api/v1/auth/login')
          .send({
            username: testUsername,
            password: testPassword
          })
      );
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token');
    });

    it('should get current user profile', async () => {
      const res = await measure('GET /api/v1/auth/me', () =>
        request(app)
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${token}`)
      );
      expect(res.status).toBe(200);
      expect(res.body.user.username).toBe(testUsername);
    });
  });

  describe('Challenges Flow', () => {
    it('should fetch all challenges', async () => {
      const res = await measure('GET /api/v1/challenges', () =>
        request(app).get('/api/v1/challenges')
      );
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('should fetch daily challenge', async () => {
      const res = await measure('GET /api/v1/challenges/daily', () =>
        request(app).get('/api/v1/challenges/daily')
      );
      // Since cron was removed, there might not be a daily challenge
      expect([200, 404]).toContain(res.status);
      if (res.status === 200) {
        challengeId = res.body.id;
      }
    });

    it('should fetch a specific challenge by ID (if daily existed or fetch from array)', async () => {
      if (!challengeId) {
        // Just pick the first challenge from the DB
        const firstChallenge = await prisma.challenge.findFirst();
        if (firstChallenge) challengeId = firstChallenge.id;
      }

      if (challengeId) {
        const res = await measure(`GET /api/v1/challenges/${challengeId}`, () =>
          request(app).get(`/api/v1/challenges/${challengeId}`)
        );
        expect(res.status).toBe(200);
        expect(res.body.id).toBe(challengeId);
      }
    });
  });

  describe('Attempts Flow', () => {
    it('should submit a valid typing attempt', async () => {
      if (!challengeId) return; // skip if DB is completely empty

      const res = await measure('POST /api/v1/attempts', () =>
        request(app)
          .post('/api/v1/attempts')
          .set('Authorization', `Bearer ${token}`)
          .send({
            userId: userId,
            challengeId: challengeId,
            wpm: 85.5,
            accuracy: 98.2,
            timeSeconds: 45
          })
      );
      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    });
  });

  describe('Users Flow', () => {
    it('should update the user profile', async () => {
      const res = await measure(`PUT /api/v1/users/${userId}`, () =>
        request(app)
          .put(`/api/v1/users/${userId}`)
          .set('Authorization', `Bearer ${token}`)
          .send({
            firstName: 'TestUpdated',
            lastName: 'User',
            username: testUsername,
            bio: 'This is a test bio'
          })
      );
      expect(res.status).toBe(200);
      expect(res.body.user.firstName).toBe('TestUpdated');
    });

    it('should fetch public profile by username', async () => {
      const res = await measure(`GET /api/v1/users/${testUsername}`, () =>
        request(app).get(`/api/v1/users/${testUsername}`)
      );
      expect(res.status).toBe(200);
      expect(res.body.bio).toBe('This is a test bio');
    });
  });

  describe('Leaderboards Flow', () => {
    it('should fetch leaderboards', async () => {
      const res = await measure('GET /api/v1/leaderboards', () =>
        request(app).get('/api/v1/leaderboards')
      );
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });
});
