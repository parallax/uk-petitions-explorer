import { Router } from 'express';
import { getDb } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const themes = db.prepare(`
    SELECT t.id, t.name, t.description, t.color,
           COUNT(DISTINCT pt.petition_id) as petition_count
    FROM themes t
    LEFT JOIN petition_themes pt ON pt.theme_id = t.id
    GROUP BY t.id
    ORDER BY petition_count DESC, t.name
  `).all();
  res.json(themes);
});

export default router;
