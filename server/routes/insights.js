import { Router } from 'express';
import { db } from '../db/sqlite.js';
import { requireAuth, requireAdmin } from '../auth.js';
import { toFullQuestion } from '../judge.js';

const router = Router();
router.use(requireAuth, requireAdmin);

function rateOf(correct, total) {
  return total ? Number((correct / total).toFixed(4)) : 0;
}

function parseDays(value) {
  if (value === undefined || value === '') return 7;
  const days = Number(value);
  return days === 7 || days === 30 ? days : null;
}

function avgLatency(value) {
  return Math.round(Number(value) || 0);
}

router.get('/overview', (req, res) => {
  const days = parseDays(req.query.days);
  if (!days) return res.status(400).json({ error: 'days 仅支持 7 或 30' });
  const since = `-${days - 1} days`;

  const students = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'student'").get().count;
  const answerTotals = db
    .prepare(
      `SELECT COUNT(*) AS answers, COALESCE(SUM(a.isCorrect), 0) AS correct,
         COUNT(DISTINCT a.userId) AS activeStudents
       FROM answers a JOIN users u ON u.id = a.userId
       WHERE u.role = 'student' AND date(a.answeredAt) >= date('now', ?)`,
    )
    .get(since);
  const sessions = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM sessions s JOIN users u ON u.id = s.userId
       WHERE u.role = 'student' AND s.submittedAt IS NOT NULL
         AND date(s.submittedAt) >= date('now', ?)`,
    )
    .get(since).count;
  const wrongTotals = db
    .prepare(
      `SELECT COUNT(*) AS wrong,
         COALESCE(SUM(CASE WHEN w.mastered = 0 THEN 1 ELSE 0 END), 0) AS unmastered
       FROM wrongbook w JOIN users u ON u.id = w.userId
       WHERE u.role = 'student'`,
    )
    .get();
  const pendingReview = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM answers a JOIN users u ON u.id = a.userId
       WHERE u.role = 'student' AND a.needsReview = 1
         AND date(a.answeredAt) >= date('now', ?)`,
    )
    .get(since).count;

  const trend = db
    .prepare(
      `WITH answer_days AS (
         SELECT date(a.answeredAt) AS day, COUNT(*) AS total,
           COALESCE(SUM(a.isCorrect), 0) AS correct,
           COUNT(DISTINCT a.userId) AS activeStudents
         FROM answers a JOIN users u ON u.id = a.userId
         WHERE u.role = 'student' AND date(a.answeredAt) >= date('now', ?)
         GROUP BY date(a.answeredAt)
       ), session_days AS (
         SELECT date(s.submittedAt) AS day, COUNT(*) AS sessions
         FROM sessions s JOIN users u ON u.id = s.userId
         WHERE u.role = 'student' AND s.submittedAt IS NOT NULL
           AND date(s.submittedAt) >= date('now', ?)
         GROUP BY date(s.submittedAt)
       ), day_keys AS (
         SELECT day FROM answer_days
         UNION
         SELECT day FROM session_days
       )
       SELECT d.day, COALESCE(a.total, 0) AS total, COALESCE(a.correct, 0) AS correct,
         COALESCE(s.sessions, 0) AS sessions, COALESCE(a.activeStudents, 0) AS activeStudents
       FROM day_keys d
       LEFT JOIN answer_days a ON a.day = d.day
       LEFT JOIN session_days s ON s.day = d.day
       ORDER BY d.day ASC`,
    )
    .all(since, since)
    .map((row) => ({
      day: row.day,
      total: row.total,
      correct: row.correct,
      rate: rateOf(row.correct, row.total),
      sessions: row.sessions,
      activeStudents: row.activeStudents,
    }));

  const byCategory = db
    .prepare(
      `SELECT q.category, COUNT(*) AS total, COALESCE(SUM(a.isCorrect), 0) AS correct
       FROM answers a
       JOIN users u ON u.id = a.userId
       JOIN questions q ON q.id = a.questionId
       WHERE u.role = 'student' AND date(a.answeredAt) >= date('now', ?)
       GROUP BY q.category
       HAVING COUNT(*) > 0
       ORDER BY total DESC, q.category ASC`,
    )
    .all(since)
    .map((row) => ({
      category: row.category,
      total: row.total,
      correct: row.correct,
      rate: rateOf(row.correct, row.total),
    }));

  const topWrongQuestions = db
    .prepare(
      `SELECT q.id, q.stem, q.category, COUNT(*) AS total,
         COALESCE(SUM(a.isCorrect), 0) AS correct
       FROM answers a
       JOIN users u ON u.id = a.userId
       JOIN questions q ON q.id = a.questionId
       WHERE u.role = 'student' AND date(a.answeredAt) >= date('now', ?)
       GROUP BY q.id
       HAVING COUNT(*) >= 3
       ORDER BY CASE WHEN q.visibility = 'public' THEN 0 ELSE 1 END,
         1.0 * COALESCE(SUM(a.isCorrect), 0) / COUNT(*) ASC,
         total DESC
       LIMIT 8`,
    )
    .all(since)
    .map((row) => ({
      id: row.id,
      stem: row.stem,
      category: row.category,
      total: row.total,
      correct: row.correct,
      rate: rateOf(row.correct, row.total),
    }));

  res.json({
    totals: {
      students,
      activeStudents: answerTotals.activeStudents,
      sessions,
      answers: answerTotals.answers,
      correct: answerTotals.correct,
      rate: rateOf(answerTotals.correct, answerTotals.answers),
      wrong: wrongTotals.wrong,
      unmastered: wrongTotals.unmastered,
      pendingReview,
    },
    trend,
    byCategory,
    topWrongQuestions,
  });
});

function isHighError(item) {
  return item.attempts >= 5 && item.rate <= 0.5;
}

router.get('/quality', (req, res) => {
  const allowedFilters = ['all', 'high-error', 'unanswered', 'no-analysis', 'ai-pending', 'disabled'];
  const filter = allowedFilters.includes(String(req.query.filter)) ? String(req.query.filter) : 'all';
  const items = db
    .prepare(
      `SELECT q.*,
         CASE WHEN trim(q.analysis) = '' THEN 1 ELSE 0 END AS analysisMissing,
         COUNT(a.id) AS attempts, COALESCE(SUM(a.isCorrect), 0) AS correct
       FROM questions q LEFT JOIN answers a ON a.questionId = q.id
       WHERE q.visibility = 'public'
       GROUP BY q.id`,
    )
    .all()
    .map((row) => ({
      ...toFullQuestion(row),
      qualityStatus: row.qualityStatus,
      aiGenerated: Boolean(row.aiGenerated),
      analysisMissing: Boolean(row.analysisMissing),
      attempts: row.attempts,
      correct: row.correct,
      rate: rateOf(row.correct, row.attempts),
    }));

  const predicates = {
    all: () => true,
    'high-error': isHighError,
    unanswered: (item) => item.attempts === 0,
    'no-analysis': (item) => item.analysisMissing,
    'ai-pending': (item) => item.aiGenerated && item.qualityStatus === 'pending',
    disabled: (item) => item.status === 'disabled',
  };
  const counts = Object.fromEntries(
    Object.entries(predicates).map(([key, predicate]) => [key, items.filter(predicate).length]),
  );
  const selected = items
    .filter(predicates[filter])
    .sort((a, b) => {
      const aHighError = isHighError(a);
      const bHighError = isHighError(b);
      if (aHighError !== bHighError) return aHighError ? -1 : 1;
      if (aHighError && a.rate !== b.rate) return a.rate - b.rate;
      return b.id - a.id;
    })
    .slice(0, 100);

  res.json({ counts, items: selected });
});

router.get('/ai-usage', (req, res) => {
  const days = parseDays(req.query.days);
  if (!days) return res.status(400).json({ error: 'days 仅支持 7 或 30' });
  const since = `-${days - 1} days`;
  const filters = [];
  const filterParams = [];

  if (req.query.purpose) {
    filters.push('l.purpose = ?');
    filterParams.push(String(req.query.purpose));
  }
  if (req.query.modelId) {
    filters.push('l.modelId = ?');
    filterParams.push(Number(req.query.modelId));
  }
  if (req.query.userId) {
    filters.push('l.userId = ?');
    filterParams.push(Number(req.query.userId));
  }

  const filterClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const periodClause = `WHERE ${[`date(l.createdAt) >= date('now', ?)`, ...filters].join(' AND ')}`;
  const periodParams = [since, ...filterParams];
  const joins = 'FROM ai_logs l LEFT JOIN users u ON u.id = l.userId LEFT JOIN ai_models m ON m.id = l.modelId';

  const totalsRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN date(l.createdAt) = date('now') THEN 1 ELSE 0 END), 0) AS todayCalls,
         COUNT(*) AS allTimeCalls,
         COALESCE(SUM(CASE WHEN date(l.createdAt) >= date('now', ?) THEN 1 ELSE 0 END), 0) AS calls,
         COALESCE(SUM(CASE WHEN date(l.createdAt) >= date('now', ?) AND l.status = 'success' THEN 1 ELSE 0 END), 0) AS success,
         AVG(CASE WHEN date(l.createdAt) >= date('now', ?) THEN l.latencyMs END) AS avgLatencyMs,
         COUNT(DISTINCT CASE WHEN date(l.createdAt) >= date('now', ?) THEN l.userId END) AS activeUsers
       ${joins}
       ${filterClause}`,
    )
    .get(since, since, since, since, ...filterParams);

  const trend = db
    .prepare(
      `SELECT date(l.createdAt) AS day, COUNT(*) AS calls,
         COALESCE(SUM(CASE WHEN l.status = 'error' THEN 1 ELSE 0 END), 0) AS failures
       ${joins}
       ${periodClause}
       GROUP BY date(l.createdAt)
       ORDER BY day ASC`,
    )
    .all(...periodParams);

  const byPurpose = db
    .prepare(
      `SELECT l.purpose, COUNT(*) AS calls,
         COALESCE(SUM(CASE WHEN l.status = 'error' THEN 1 ELSE 0 END), 0) AS failures,
         AVG(l.latencyMs) AS avgLatencyMs
       ${joins}
       ${periodClause}
       GROUP BY l.purpose
       ORDER BY calls DESC, l.purpose ASC`,
    )
    .all(...periodParams)
    .map((row) => ({
      purpose: row.purpose,
      calls: row.calls,
      failures: row.failures,
      avgLatencyMs: avgLatency(row.avgLatencyMs),
    }));

  const items = db
    .prepare(
      `SELECT l.id, u.username, l.purpose, l.modelId, m.name AS modelName,
         CASE WHEN l.status = 'success' THEN 1 ELSE 0 END AS ok,
         l.latencyMs, l.error, l.createdAt
       ${joins}
       ${periodClause}
       ORDER BY l.id DESC
       LIMIT 100`,
    )
    .all(...periodParams)
    .map((row) => ({ ...row, ok: Boolean(row.ok) }));

  res.json({
    totals: {
      todayCalls: totalsRow.todayCalls,
      allTimeCalls: totalsRow.allTimeCalls,
      calls: totalsRow.calls,
      success: totalsRow.success,
      successRate: rateOf(totalsRow.success, totalsRow.calls),
      avgLatencyMs: avgLatency(totalsRow.avgLatencyMs),
      activeUsers: totalsRow.activeUsers,
    },
    trend,
    byPurpose,
    items,
  });
});

export default router;
