import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { config, ROOT_DIR } from './config.js';
import { openDatabase } from './db.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createPublicRouter } from './routes/public.js';
import { seedDatabase } from './seed.js';

export function createApp({ dbPath = config.sqlitePath, seed = config.seedDemoData, sendOtp } = {}) {
  const db = openDatabase(dbPath);
  if (seed) {
    seedDatabase(db);
  }

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false
    })
  );
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',')
    })
  );
  app.use(express.json({ limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false
  });

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1', createPublicRouter(db));
  app.use('/api/v1/auth', createAuthRouter(db, { sendOtp }));
  app.use('/api/v1/admin', createAdminRouter(db));

  // Serve built web app in production if present
  const webDist = path.join(ROOT_DIR, 'apps', 'web', 'dist');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, db };
}
