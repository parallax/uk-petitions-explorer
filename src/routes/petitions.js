import { Router } from 'express';
import { getDb } from '../db.js';

const router = Router();

router.get('/', (req, res) => {
  const db = getDb();
  const { theme, state, q, dateFrom, dateTo, sort = 'signatures', page = 1, limit = 30 } = req.query;
  const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);

  let where = [];
  let params = [];

  if (state && state !== 'all') {
    where.push('p.state = ?');
    params.push(state);
  }
  if (q) {
    where.push('(p.action LIKE ? OR p.background LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (theme) {
    where.push('EXISTS (SELECT 1 FROM petition_themes pt WHERE pt.petition_id = p.id AND pt.theme_id = ?)');
    params.push(parseInt(theme, 10));
  }
  if (dateFrom) {
    where.push('p.opened_at >= ?');
    params.push(dateFrom);
  }
  if (dateTo) {
    // dateTo is YYYY-MM — match through end of that month
    where.push("p.opened_at < date(?, '+1 month')");
    params.push(dateTo + '-01');
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const orderBy = sort === 'newest' ? 'p.opened_at DESC'
    : sort === 'oldest' ? 'p.opened_at ASC'
    : 'p.signature_count DESC';

  const total = db.prepare(`SELECT COUNT(*) as n FROM petitions p ${whereClause}`).get(...params).n;

  const petitions = db
    .prepare(
      `SELECT p.id, p.action, p.state, p.signature_count, p.opened_at, p.closed_at, p.departments
       FROM petitions p ${whereClause}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`
    )
    .all(...params, parseInt(limit, 10), offset);

  // Fetch all themes for this page of petitions in one query
  const petitionIds = petitions.map(p => p.id);
  const themeRows = petitionIds.length
    ? db.prepare(`
        SELECT pt.petition_id, t.id, t.name, t.color
        FROM themes t
        JOIN petition_themes pt ON pt.theme_id = t.id
        WHERE pt.petition_id IN (${petitionIds.map(() => '?').join(',')})
      `).all(...petitionIds)
    : [];

  const themesByPetition = {};
  for (const row of themeRows) {
    (themesByPetition[row.petition_id] ??= []).push({ id: row.id, name: row.name, color: row.color });
  }

  res.json({
    petitions: petitions.map(p => ({
      ...p,
      departments: p.departments ? JSON.parse(p.departments) : [],
      themes: themesByPetition[p.id] ?? [],
    })),
    total,
    page: parseInt(page, 10),
    pages: Math.ceil(total / parseInt(limit, 10)),
  });
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const petition = db.prepare('SELECT * FROM petitions WHERE id = ?').get(req.params.id);
  if (!petition) return res.status(404).json({ error: 'Not found' });

  const themes = db
    .prepare(
      `SELECT t.id, t.name, t.color FROM themes t
       JOIN petition_themes pt ON pt.theme_id = t.id
       WHERE pt.petition_id = ?`
    )
    .all(petition.id);

  res.json({
    ...petition,
    departments: petition.departments ? JSON.parse(petition.departments) : [],
    themes,
  });
});

export default router;
