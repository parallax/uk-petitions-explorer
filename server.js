import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';
import { initSchema } from './src/schema.js';
import { getDb } from './src/db.js';
import petitionsRouter from './src/routes/petitions.js';
import themesRouter from './src/routes/themes.js';
import mapRouter from './src/routes/map.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

initSchema();

app.use(express.json());

// Serve downloaded GeoJSON and static data
app.use('/data', express.static(join(__dirname, 'data')));

// API routes
app.use('/api/petitions', petitionsRouter);
app.use('/api/themes', themesRouter);
app.use('/api/map', mapRouter);

app.get('/api/status', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT MAX(last_fetched_at) as lastFetched FROM petitions').get();
  res.json({ lastFetched: row?.lastFetched ?? null });
});

// Serve built React app in production
const clientBuild = join(__dirname, 'client', 'dist');
if (existsSync(clientBuild)) {
  app.use(express.static(clientBuild));
  app.get('*', (req, res) => {
    res.sendFile(join(clientBuild, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`API server running at http://localhost:${PORT}`);
});
