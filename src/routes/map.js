import { Router } from 'express';
import { getDb } from '../db.js';

const router = Router();

// Map data for a single petition
router.get('/petition/:id', (req, res) => {
  const db = getDb();
  const id = parseInt(req.params.id, 10);

  const petition = db.prepare('SELECT id, action, signature_count, state FROM petitions WHERE id = ?').get(id);
  if (!petition) return res.status(404).json({ error: 'Not found' });

  const rows = db.prepare(`
    SELECT
      pc.ons_code,
      c.name,
      pc.signature_count,
      pc.mp,
      c.electorate,
      CASE
        WHEN c.electorate > 0 THEN ROUND(pc.signature_count * 100.0 / c.electorate, 4)
        ELSE NULL
      END as pct_of_electorate
    FROM petition_constituencies pc
    LEFT JOIN constituencies c ON c.ons_code = pc.ons_code
    WHERE pc.petition_id = ?
  `).all(id);

  const maxPct = rows.reduce((m, r) => Math.max(m, r.pct_of_electorate || 0), 0);
  const maxCount = rows.reduce((m, r) => Math.max(m, r.signature_count || 0), 0);

  res.json({ petition, constituencies: rows, maxPct, maxCount });
});

// Aggregate map data for a theme
router.get('/theme/:id', (req, res) => {
  const db = getDb();
  const id = parseInt(req.params.id, 10);

  const theme = db.prepare('SELECT * FROM themes WHERE id = ?').get(id);
  if (!theme) return res.status(404).json({ error: 'Not found' });

  const rows = db.prepare(`
    SELECT
      pc.ons_code,
      c.name,
      SUM(pc.signature_count) as total_signatures,
      AVG(CASE WHEN c.electorate > 0 THEN pc.signature_count * 100.0 / c.electorate ELSE NULL END) as avg_pct,
      COUNT(DISTINCT pc.petition_id) as petition_count,
      c.electorate
    FROM petition_constituencies pc
    JOIN petition_themes pt ON pt.petition_id = pc.petition_id
    LEFT JOIN constituencies c ON c.ons_code = pc.ons_code
    WHERE pt.theme_id = ?
    GROUP BY pc.ons_code
  `).all(id);

  const maxPct = rows.reduce((m, r) => Math.max(m, r.avg_pct || 0), 0);
  const maxCount = rows.reduce((m, r) => Math.max(m, r.total_signatures || 0), 0);

  res.json({ theme, constituencies: rows.map(r => ({
    ...r,
    pct_of_electorate: r.avg_pct,
    signature_count: r.total_signatures,
  })), maxPct, maxCount });
});

// Top constituencies for a constituency
router.get('/constituency/:ons_code', (req, res) => {
  const db = getDb();
  const { ons_code } = req.params;

  const constituency = db.prepare('SELECT * FROM constituencies WHERE ons_code = ?').get(ons_code);
  if (!constituency) return res.status(404).json({ error: 'Not found' });

  const topPetitions = db.prepare(`
    SELECT
      p.id, p.action, p.state, p.signature_count as total_signatures,
      pc.signature_count as local_signatures,
      CASE
        WHEN c.electorate > 0 THEN ROUND(pc.signature_count * 100.0 / c.electorate, 4)
        ELSE NULL
      END as pct_of_electorate
    FROM petition_constituencies pc
    JOIN petitions p ON p.id = pc.petition_id
    LEFT JOIN constituencies c ON c.ons_code = pc.ons_code
    WHERE pc.ons_code = ?
    ORDER BY pct_of_electorate DESC NULLS LAST, pc.signature_count DESC
    LIMIT 20
  `).all(ons_code);

  res.json({ constituency, topPetitions });
});

export default router;
