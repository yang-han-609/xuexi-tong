import { Router } from 'express';
import { db } from '../db/sqlite.js';
import { requireAuth, requireStudent } from '../auth.js';
import { isCorrect, normalizeAnswerForType, toPublicQuestion } from '../judge.js';

const router = Router();
router.use(requireAuth, requireStudent);

router.get('/', (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 12));
  const where = ["status = 'published'", "(visibility = 'public' OR ownerId = ?)"];
  const params = [req.user.id];

  if (req.query.category) {
    where.push('category = ?');
    params.push(String(req.query.category));
  }
  if (['single', 'multiple', 'judge'].includes(String(req.query.type))) {
    where.push('type = ?');
    params.push(String(req.query.type));
  }
  if (req.query.search) {
    where.push('stem LIKE ?');
    params.push(`%${String(req.query.search).slice(0, 80)}%`);
  }

  const clause = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) AS count FROM questions WHERE ${clause}`).get(...params).count;
  const rows = db
    .prepare(`SELECT * FROM questions WHERE ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize);

  res.json({
    items: rows.map(toPublicQuestion),
    total,
    page,
    pageSize,
  });
});

router.get('/categories', (req, res) => {
  const rows = db
    .prepare(
      `SELECT category, COUNT(*) AS count
       FROM questions
       WHERE status = 'published' AND (visibility = 'public' OR ownerId = ?)
       GROUP BY category
       ORDER BY count DESC, category ASC`,
    )
    .all(req.user.id);
  res.json({ items: rows });
});

router.get('/today', (req, res) => {
  const row = db
    .prepare(
      "SELECT * FROM questions WHERE visibility = 'public' AND status = 'published' AND type NOT IN ('fill', 'short') ORDER BY RANDOM() LIMIT 1",
    )
    .get();
  if (!row) return res.status(404).json({ error: '题库还没有题目' });
  res.json({ question: toPublicQuestion(row) });
});

router.get('/:id', (req, res) => {
  const row = db
    .prepare(
      `SELECT * FROM questions
       WHERE id = ? AND status = 'published' AND (visibility = 'public' OR ownerId = ?)`,
    )
    .get(Number(req.params.id), req.user.id);
  if (!row) return res.status(404).json({ error: '题目不存在或不可见' });
  res.json({ question: toPublicQuestion(row) });
});

router.post('/:id/check', (req, res) => {
  const row = db
    .prepare(
      `SELECT * FROM questions
       WHERE id = ? AND status = 'published' AND (visibility = 'public' OR ownerId = ?)`,
    )
    .get(Number(req.params.id), req.user.id);
  if (!row) return res.status(404).json({ error: '题目不存在或不可见' });

  const answer = JSON.parse(row.answer);
  const userAnswer = normalizeAnswerForType(req.body?.answer || [], row.type);
  const needsReview = row.type === 'short' && userAnswer.length > 0;
  res.json({
    isCorrect: needsReview ? false : isCorrect({ type: row.type, answer }, userAnswer),
    needsReview,
    answer,
    analysis: row.analysis,
  });
});

export default router;
