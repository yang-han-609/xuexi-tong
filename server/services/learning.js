import { db } from '../db/sqlite.js';

function rateOf(correct, total) {
  return total ? Number((correct / total).toFixed(4)) : 0;
}

export function getLearningDetail(userId, days = 30) {
  const since = `-${days - 1} days`;
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(isCorrect), 0) AS correct,
         COALESCE(SUM(needsReview), 0) AS pendingReview
       FROM answers WHERE userId = ?`,
    )
    .get(userId);
  const sessionCount = db
    .prepare('SELECT COUNT(*) AS count FROM sessions WHERE userId = ? AND submittedAt IS NOT NULL')
    .get(userId).count;
  const wrong = db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE userId = ?').get(userId).count;
  const mastered = db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE userId = ? AND mastered = 1').get(userId).count;

  const trend = db
    .prepare(
      `SELECT date(answeredAt) AS day, COUNT(*) AS total, COALESCE(SUM(isCorrect), 0) AS correct
       FROM answers
       WHERE userId = ? AND date(answeredAt) >= date('now', ?)
       GROUP BY date(answeredAt) ORDER BY day ASC`,
    )
    .all(userId, since)
    .map((row) => ({ ...row, rate: rateOf(row.correct, row.total) }));

  const byCategory = db
    .prepare(
      `SELECT q.category, COUNT(*) AS total, COALESCE(SUM(a.isCorrect), 0) AS correct
       FROM answers a JOIN questions q ON q.id = a.questionId
       WHERE a.userId = ? AND date(a.answeredAt) >= date('now', ?)
       GROUP BY q.category ORDER BY total DESC`,
    )
    .all(userId, since)
    .map((row) => ({ ...row, rate: rateOf(row.correct, row.total) }));

  const wrongQuestions = db
    .prepare(
      `SELECT q.id, q.stem, q.category, w.wrongCount, w.mastered, w.lastWrongAt
       FROM wrongbook w JOIN questions q ON q.id = w.questionId
       WHERE w.userId = ?
       ORDER BY w.mastered ASC, w.wrongCount DESC, w.lastWrongAt DESC LIMIT 12`,
    )
    .all(userId)
    .map((row) => ({ ...row, mastered: Boolean(row.mastered) }));

  const sessions = db
    .prepare(
      `SELECT id, mode, category, total, correctCount, correctRate, durationSec, startedAt, submittedAt, taskId
       FROM sessions WHERE userId = ? AND submittedAt IS NOT NULL ORDER BY id DESC LIMIT 20`,
    )
    .all(userId);

  const period = trend.reduce(
    (acc, day) => ({ total: acc.total + day.total, correct: acc.correct + day.correct }),
    { total: 0, correct: 0 },
  );

  return {
    totals: {
      total: totals.total,
      correct: totals.correct,
      rate: rateOf(totals.correct, totals.total),
      sessionCount,
      wrong,
      mastered,
      unmastered: Math.max(0, wrong - mastered),
      pendingReview: totals.pendingReview,
    },
    period: { days, total: period.total, correct: period.correct, rate: rateOf(period.correct, period.total) },
    trend,
    byCategory,
    wrongQuestions,
    sessions,
  };
}
