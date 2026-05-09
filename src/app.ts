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
