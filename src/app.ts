import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';

import authRoutes from './routes/auth';
import challengeRoutes from './routes/challenges';
import attemptRoutes from './routes/attempts';
import leaderboardRoutes from './routes/leaderboards';
import userRoutes from './routes/users';

import swaggerUi from 'swagger-ui-express';
import swaggerDocument from './swagger.json';
import './lib/passport'; // Initialize passport strategies
import passport from 'passport';

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
app.use(passport.initialize());

// Swagger docs
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
// Root path - API Discovery Page
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Typer API Gateway</title>
        <style>
            :root { --bg: #0f172a; --card: #1e293b; --accent: #38bdf8; --text: #f8fafc; }
            body { font-family: 'Inter', system-ui, sans-serif; background: var(--bg); color: var(--text); display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
            .container { background: var(--card); padding: 2rem; border-radius: 1rem; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); border: 1px solid rgba(255,255,255,0.1); width: 90%; max-width: 600px; }
            h1 { color: var(--accent); margin-top: 0; }
            .endpoint { background: rgba(0,0,0,0.2); padding: 0.75rem; border-radius: 0.5rem; margin-bottom: 0.75rem; border-left: 4px solid var(--accent); }
            .endpoint a { color: var(--accent); text-decoration: none; font-weight: bold; }
            .endpoint code { background: #000; padding: 0.2rem 0.4rem; border-radius: 0.25rem; font-size: 0.9rem; }
            .badge { font-size: 0.7rem; text-transform: uppercase; padding: 2px 6px; border-radius: 4px; background: #334155; margin-left: 8px; }
        </style>
    </head>
    <body>
        <div class="container">
            <h1>🚀 Typer API</h1>
            <p>Welcome to the Typer backend. Use the endpoints below to interact with the platform.</p>
            
            <div class="endpoint">
                <a href="/api-docs">📚 API Documentation</a>
                <span class="badge">Swagger UI</span>
                <p>Interactive OpenAPI spec and testing playground.</p>
            </div>

            <div class="endpoint">
                <code>/api/v1/challenges</code>
                <p>Fetch typing challenges (standard and daily).</p>
            </div>

            <div class="endpoint">
                <code>/api/v1/auth</code>
                <p>User registration, login, and OAuth callbacks.</p>
            </div>

            <div class="endpoint">
                <code>/api/v1/leaderboards</code>
                <p>Global rankings by WPM, accuracy, and streaks.</p>
            </div>

            <div class="endpoint">
                <code>/api/v1/users/:username</code>
                <p>Retrieve public profile data for any user.</p>
            </div>

            <div class="endpoint">
                <a href="/health">✅ Health Check</a>
                <p>System status monitoring.</p>
            </div>
        </div>
    </body>
    </html>
  `);
});

app.get('/swagger', (req, res) => res.redirect('/api-docs'));

// Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/challenges', challengeRoutes);
app.use('/api/v1/attempts', attemptRoutes);
app.use('/api/v1/leaderboards', leaderboardRoutes);
app.use('/api/v1/users', userRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

export default app;
