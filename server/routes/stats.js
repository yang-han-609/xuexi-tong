import { Router } from 'express';
import { db } from '../db/sqlite.js';
import { requireAuth, requireAdmin, requireStudent } from '../auth.js';

import { getLearningDetail } from '../services/learning.js';

const router = Router();
router.use(requireAuth);

router.get('/detail', requireStudent, (req, res) => {
  const days = Number(req.query.days || 30);
  if (![7, 30].includes(days)) return res.status(400).json({ error: 'days 仅支持 7 或 30' });
  res.json(getLearningDetail(req.user.id, days));
});

router.get('/overview', requireStudent, (req, res) => {
  const userId = req.user.id;
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(isCorrect), 0) AS correct
       FROM answers WHERE userId = ?`,
    )
    .get(userId);
  const sessionCount = db.prepare('SELECT COUNT(*) AS count FROM sessions WHERE userId = ? AND submittedAt IS NOT NULL').get(userId).count;
  const wrong = db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE userId = ?').get(userId).count;
  const mastered = db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE userId = ? AND mastered = 1').get(userId).count;

  const byCategory = db
    .prepare(
      `SELECT q.category, COUNT(*) AS total, COALESCE(SUM(a.isCorrect), 0) AS correct
       FROM answers a JOIN questions q ON q.id = a.questionId
       WHERE a.userId = ?
       GROUP BY q.category
       ORDER BY total DESC`,
    )
    .all(userId)
    .map((row) => ({ ...row, rate: row.total ? Number((row.correct / row.total).toFixed(4)) : 0 }));

  const last7Days = db
    .prepare(
      `SELECT date(answeredAt) AS day, COUNT(*) AS total, COALESCE(SUM(isCorrect), 0) AS correct
       FROM answers
       WHERE userId = ? AND date(answeredAt) >= date('now', '-6 days')
       GROUP BY day ORDER BY day ASC`,
    )
    .all(userId)
    .map((row) => ({ ...row, rate: row.total ? Number((row.correct / row.total).toFixed(4)) : 0 }));

  res.json({
    totals: {
      total: totals.total,
      correct: totals.correct,
      rate: totals.total ? Number((totals.correct / totals.total).toFixed(4)) : 0,
      sessionCount,
      wrong,
      mastered,
      unmastered: Math.max(0, wrong - mastered),
    },
    byCategory,
    last7Days,
  });
});

router.get('/admin', requireAdmin, (req, res) => {
  const count = (sql, ...params) => db.prepare(sql).get(...params).count;
  res.json({
    users: count("SELECT COUNT(*) AS count FROM users WHERE role = 'student'"),
    publicQuestions: count("SELECT COUNT(*) AS count FROM questions WHERE visibility = 'public'"),
    privateQuestions: count("SELECT COUNT(*) AS count FROM questions WHERE visibility = 'private'"),
    sessions: count(
      `SELECT COUNT(*) AS count FROM sessions s
       JOIN users u ON u.id = s.userId
       WHERE s.submittedAt IS NOT NULL AND u.role = 'student'`,
    ),
    answers: count(
      `SELECT COUNT(*) AS count FROM answers a
       JOIN users u ON u.id = a.userId
       WHERE u.role = 'student'`,
    ),
    aiCalls: count('SELECT COUNT(*) AS count FROM ai_logs'),
    importJobs: count('SELECT COUNT(*) AS count FROM import_jobs'),
  });
});

export default router;
