import { Router } from 'express';
import { db, transaction } from '../db/sqlite.js';
import { requireAuth, requireStudent } from '../auth.js';
import { toFullQuestion } from '../judge.js';
import { validateQuestionInput } from '../validate.js';

const router = Router();
router.use(requireAuth, requireStudent);

router.get('/questions', (req, res) => {
  const where = ['ownerId = ?'];
  const params = [req.user.id];
  if (req.query.status && ['draft', 'published', 'hidden', 'disabled'].includes(String(req.query.status))) {
    where.push('status = ?');
    params.push(String(req.query.status));
  }
  if (req.query.category) {
    where.push('category = ?');
    params.push(String(req.query.category));
  }
  if (req.query.search) {
    where.push('stem LIKE ?');
    params.push(`%${String(req.query.search).slice(0, 80)}%`);
  }

  const rows = db
    .prepare(`SELECT * FROM questions WHERE ${where.join(' AND ')} ORDER BY updatedAt DESC, id DESC`)
    .all(...params);
  res.json({ items: rows.map(toFullQuestion) });
});

router.get('/questions/categories', (req, res) => {
  const rows = db
    .prepare('SELECT category, COUNT(*) AS count FROM questions WHERE ownerId = ? GROUP BY category ORDER BY count DESC')
    .all(req.user.id);
  res.json({ items: rows });
});

router.post('/questions/batch', (req, res) => {
  const rawIds = req.body?.ids;
  if (!Array.isArray(rawIds) || !rawIds.length || rawIds.length > 500) {
    return res.status(400).json({ error: '请选择 1–500 道题' });
  }
  if (rawIds.some((id) => !Number.isInteger(Number(id)) || Number(id) <= 0)) {
    return res.status(400).json({ error: '题目编号不合法' });
  }

  const ids = [...new Set(rawIds.map(Number))];
  const action = String(req.body?.action || '');
  if (!['category', 'status', 'delete'].includes(action)) {
    return res.status(400).json({ error: '批量操作不合法' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const owned = db
    .prepare(`SELECT id FROM questions WHERE ownerId = ? AND id IN (${placeholders})`)
    .all(req.user.id, ...ids);
  if (owned.length !== ids.length) return res.status(404).json({ error: '部分题目不存在或不属于你' });

  let category;
  let status;
  if (action === 'category') {
    category = String(req.body?.category || '').trim().slice(0, 40);
    if (!category) return res.status(400).json({ error: '请输入统一分类' });
  }
  if (action === 'status') {
    status = String(req.body?.status || '');
    if (!['draft', 'published', 'hidden'].includes(status)) {
      return res.status(400).json({ error: '状态不合法' });
    }
  }

  let softDeleted = 0;
  let deleted = 0;
  let removedAnswers = 0;
  let removedWrongs = 0;
  transaction(() => {
    if (action === 'category') {
      db.prepare(
        `UPDATE questions SET category = ?, updatedAt = datetime('now')
         WHERE ownerId = ? AND id IN (${placeholders})`,
      ).run(category, req.user.id, ...ids);
      return;
    }
    if (action === 'status') {
      db.prepare(
        `UPDATE questions SET status = ?, updatedAt = datetime('now')
         WHERE ownerId = ? AND id IN (${placeholders})`,
      ).run(status, req.user.id, ...ids);
      return;
    }

    for (const id of ids) {
      removedAnswers += db.prepare('SELECT COUNT(*) AS count FROM answers WHERE questionId = ?').get(id).count;
      removedWrongs += db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE questionId = ?').get(id).count;
      db.prepare('DELETE FROM questions WHERE id = ? AND ownerId = ?').run(id, req.user.id);
      deleted += 1;
    }
  });

  res.json({
    ok: true,
    updated: action === 'delete' ? 0 : ids.length,
    softDeleted,
    deleted,
    removedAnswers,
    removedWrongs,
    category,
    status,
  });
});

router.post('/questions', (req, res) => {
  const checked = validateQuestionInput(req.body);
  if (!checked.ok) return res.status(400).json({ error: checked.errors.join('；'), errors: checked.errors });
  const q = checked.question;
  const result = db
    .prepare(
      `INSERT INTO questions
       (ownerId, visibility, type, stem, options, answer, analysis, category, difficulty,
        status, source, aiGenerated, qualityStatus, createdBy)
       VALUES (?, 'private', ?, ?, ?, ?, ?, ?, ?, 'published', 'manual', 0, 'approved', ?)`,
    )
    .run(
      req.user.id,
      q.type,
      q.stem,
      JSON.stringify(q.options),
      JSON.stringify(q.answer),
      q.analysis,
      q.category,
      q.difficulty,
      req.user.id,
    );
  const row = db.prepare('SELECT * FROM questions WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ question: toFullQuestion(row) });
});

router.put('/questions/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM questions WHERE id = ? AND ownerId = ?').get(id, req.user.id);
  if (!existing) return res.status(404).json({ error: '题目不存在或不属于你' });

  const checked = validateQuestionInput(req.body);
  if (!checked.ok) return res.status(400).json({ error: checked.errors.join('；'), errors: checked.errors });
  const q = checked.question;
  db.prepare(
    `UPDATE questions SET type = ?, stem = ?, options = ?, answer = ?, analysis = ?,
       category = ?, difficulty = ?, updatedAt = datetime('now')
     WHERE id = ? AND ownerId = ?`,
  ).run(
    q.type,
    q.stem,
    JSON.stringify(q.options),
    JSON.stringify(q.answer),
    q.analysis,
    q.category,
    q.difficulty,
    id,
    req.user.id,
  );
  const row = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  res.json({ question: toFullQuestion(row) });
});

router.patch('/questions/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '');
  if (!['draft', 'published', 'hidden', 'disabled'].includes(status)) {
    return res.status(400).json({ error: '状态不合法' });
  }
  const existing = db.prepare('SELECT * FROM questions WHERE id = ? AND ownerId = ?').get(id, req.user.id);
  if (!existing) return res.status(404).json({ error: '题目不存在或不属于你' });
  db.prepare("UPDATE questions SET status = ?, updatedAt = datetime('now') WHERE id = ?").run(status, id);
  res.json({ ok: true, status });
});

router.delete('/questions/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM questions WHERE id = ? AND ownerId = ?').get(id, req.user.id);
  if (!existing) return res.status(404).json({ error: '题目不存在或不属于你' });

  const removed = transaction(() => {
    const answers = db.prepare('SELECT COUNT(*) AS count FROM answers WHERE questionId = ?').get(id).count;
    const wrongs = db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE questionId = ?').get(id).count;
    db.prepare('DELETE FROM questions WHERE id = ? AND ownerId = ?').run(id, req.user.id);
    return { answers, wrongs };
  });
  res.json({ ok: true, removed });
});

export default router;
