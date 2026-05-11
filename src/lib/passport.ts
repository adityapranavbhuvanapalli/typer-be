import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as GitHubStrategy } from 'passport-github2';
import prisma from './db';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8000';

// ─── Google Strategy ───────────────────────────────────────────────────────
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_ID !== 'your_google_client_id') {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.AUTH_GOOGLE_ID!,
        clientSecret: process.env.AUTH_GOOGLE_SECRET!,
        callbackURL: `${BACKEND_URL}/api/v1/auth/google/callback`,
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          const image = profile.photos?.[0]?.value;
          const name = profile.displayName;

          // 1. Check if OAuth account already linked
          let account = await prisma.account.findUnique({
            where: { provider_providerAccountId: { provider: 'google', providerAccountId: profile.id } },
            include: { user: true },
          });

          if (account) {
            return done(null, account.user);
          }

          // 2. Check if a user with the same email exists (link the account)
          let user = email ? await prisma.user.findUnique({ where: { email } }) : null;

          if (!user) {
            // 3. Create a brand new user
            const baseUsername = (name || email?.split('@')[0] || 'user').toLowerCase().replace(/\s+/g, '');
            let username = baseUsername;
            let counter = 1;
            while (await prisma.user.findUnique({ where: { username } })) {
              username = `${baseUsername}${counter++}`;
            }

            user = await prisma.user.create({
              data: {
                email: email || null,
                username,
                name,
                image: image || null,
              },
            });
          }

          // 4. Link the OAuth account
          await prisma.account.create({
            data: {
              userId: user.id,
              type: 'oauth',
              provider: 'google',
              providerAccountId: profile.id,
            },
          });

          return done(null, user);
        } catch (err) {
          return done(err as Error);
        }
      }
    )
  );
} else {
  console.warn('Google OAuth ID not configured. Google login will be disabled.');
}

// ─── GitHub Strategy ───────────────────────────────────────────────────────
if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_ID !== 'your-github-client-id') {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.AUTH_GITHUB_ID!,
        clientSecret: process.env.AUTH_GITHUB_SECRET!,
        callbackURL: `${BACKEND_URL}/api/v1/auth/github/callback`,
        scope: ['user:email'],
      },
      async (_accessToken: string, _refreshToken: string, profile: any, done: any) => {
        try {
          const email = profile.emails?.[0]?.value;
          const image = profile.photos?.[0]?.value;

          let account = await prisma.account.findUnique({
            where: { provider_providerAccountId: { provider: 'github', providerAccountId: String(profile.id) } },
            include: { user: true },
          });

          if (account) {
            return done(null, account.user);
          }

          let user = email ? await prisma.user.findUnique({ where: { email } }) : null;

          if (!user) {
            const baseUsername = (profile.username || email?.split('@')[0] || 'user').toLowerCase().replace(/\s+/g, '');
            let username = baseUsername;
            let counter = 1;
            while (await prisma.user.findUnique({ where: { username } })) {
              username = `${baseUsername}${counter++}`;
            }

            user = await prisma.user.create({
              data: {
                email: email || null,
                username,
                name: profile.displayName || profile.username,
                image: image || null,
              },
            });
          }

          await prisma.account.create({
            data: {
              userId: user.id,
              type: 'oauth',
              provider: 'github',
              providerAccountId: String(profile.id),
            },
          });

          return done(null, user);
        } catch (err) {
          return done(err as Error);
        }
      }
    )
  );
} else {
  console.warn('GitHub OAuth ID not configured. GitHub login will be disabled.');
}

export default passport;
