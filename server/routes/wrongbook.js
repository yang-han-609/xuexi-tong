import { Router } from 'express';
import { db } from '../db/sqlite.js';
import { requireAuth, requireStudent } from '../auth.js';
import { toFullQuestion } from '../judge.js';

const router = Router();
router.use(requireAuth, requireStudent);

router.get('/', (req, res) => {
  const where = ['w.userId = ?', "(q.visibility = 'public' OR q.ownerId = ?)"];
  const params = [req.user.id, req.user.id];

  if (req.query.mastered === '0' || req.query.mastered === '1') {
    where.push('w.mastered = ?');
    params.push(Number(req.query.mastered));
  }
  if (req.query.category) {
    where.push('q.category = ?');
    params.push(String(req.query.category));
  }

  const rows = db
    .prepare(
      `SELECT q.*, w.wrongCount, w.mastered, w.lastWrongAt
       FROM wrongbook w JOIN questions q ON q.id = w.questionId
       WHERE ${where.join(' AND ')}
       ORDER BY w.lastWrongAt DESC`,
    )
    .all(...params);

  res.json({
    items: rows.map((row) => ({
      ...toFullQuestion(row),
      wrongCount: row.wrongCount,
      mastered: Boolean(row.mastered),
      lastWrongAt: row.lastWrongAt,
      disabled: row.status !== 'published',
    })),
  });
});

router.patch('/:questionId', (req, res) => {
  const questionId = Number(req.params.questionId);
  const mastered = req.body?.mastered ? 1 : 0;
  const result = db
    .prepare("UPDATE wrongbook SET mastered = ?, updatedAt = datetime('now') WHERE userId = ? AND questionId = ?")
    .run(mastered, req.user.id, questionId);
  if (!result.changes) return res.status(404).json({ error: '错题记录不存在' });
  res.json({ ok: true, mastered: Boolean(mastered) });
});

router.delete('/:questionId', (req, res) => {
  const result = db
    .prepare('DELETE FROM wrongbook WHERE userId = ? AND questionId = ?')
    .run(req.user.id, Number(req.params.questionId));
  if (!result.changes) return res.status(404).json({ error: '错题记录不存在' });
  res.json({ ok: true });
});

export default router;
