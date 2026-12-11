import { Router } from 'express';
import { db } from '../db/sqlite.js';
import { requireAuth, requireStudent } from '../auth.js';
import { toPublicQuestion } from '../judge.js';

const router = Router();
router.use(requireAuth, requireStudent);

function visibleQuestion(id, userId) {
  return db
    .prepare(
      `SELECT * FROM questions
       WHERE id = ? AND status = 'published' AND (visibility = 'public' OR ownerId = ?)`,
    )
    .get(id, userId);
}

router.get('/', (req, res) => {
  const rows = db
    .prepare(
      `SELECT q.*, f.createdAt AS favoritedAt
       FROM favorites f JOIN questions q ON q.id = f.questionId
       WHERE f.userId = ?
       ORDER BY f.id DESC`,
    )
    .all(req.user.id);
  res.json({
    items: rows.map((row) => ({
      ...toPublicQuestion(row),
      favoritedAt: row.favoritedAt,
      available: row.status === 'published' && (row.visibility === 'public' || row.ownerId === req.user.id),
    })),
  });
});

router.get('/ids', (req, res) => {
  const rows = db.prepare('SELECT questionId FROM favorites WHERE userId = ?').all(req.user.id);
  res.json({ ids: rows.map((row) => row.questionId) });
});

router.post('/:questionId', (req, res) => {
  const questionId = Number(req.params.questionId);
  if (!visibleQuestion(questionId, req.user.id)) {
    return res.status(404).json({ error: '题目不存在或不可见' });
  }
  db.prepare('INSERT OR IGNORE INTO favorites (userId, questionId) VALUES (?, ?)').run(req.user.id, questionId);
  res.status(201).json({ favorited: true, questionId });
});

router.delete('/:questionId', (req, res) => {
  const questionId = Number(req.params.questionId);
  db.prepare('DELETE FROM favorites WHERE userId = ? AND questionId = ?').run(req.user.id, questionId);
  res.json({ favorited: false, questionId });
});

export default router;
