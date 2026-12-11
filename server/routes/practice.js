import { Router } from 'express';
import { db, transaction } from '../db/sqlite.js';
import { requireAuth, requireStudent } from '../auth.js';
import { gradeQuestions, toFullQuestion, toPublicQuestion } from '../judge.js';
import { gradeShortAnswers } from '../ai/index.js';

const router = Router();
router.use(requireAuth, requireStudent);

function parseSqliteDate(value) {
  if (!value) return new Date();
  return new Date(`${String(value).replace(' ', 'T')}Z`);
}

function buildResult(sessionId, userId) {
  const session = db.prepare('SELECT * FROM sessions WHERE id = ? AND userId = ?').get(sessionId, userId);
  if (!session) return null;
  const ids = JSON.parse(session.questionIds);
  const questions = ids
    .map((id) => db.prepare('SELECT * FROM questions WHERE id = ?').get(id))
    .filter(Boolean);
  const answers = db.prepare('SELECT * FROM answers WHERE sessionId = ?').all(sessionId);
  const answerMap = new Map(answers.map((row) => [row.questionId, row]));

  return {
    session: {
      id: session.id,
      mode: session.mode,
      category: session.category,
      total: session.total,
      correctCount: session.correctCount,
      correctRate: session.correctRate,
      durationSec: session.durationSec,
      startedAt: session.startedAt,
      submittedAt: session.submittedAt,
    },
    questions: questions.map((row) => {
      const answer = answerMap.get(row.id);
      return {
        ...toFullQuestion(row),
        userAnswer: answer ? JSON.parse(answer.userAnswer) : [],
        isCorrect: answer ? Boolean(answer.isCorrect) : false,
        needsReview: answer ? Boolean(answer.needsReview) : false,
        answered: Boolean(answer),
      };
    }),
  };
}

router.post('/start', (req, res) => {
  const taskId = Number(req.body?.taskId) || null;
  const task = taskId
    ? db.prepare('SELECT * FROM study_tasks WHERE id = ? AND (userId = ? OR userId IS NULL)').get(taskId, req.user.id)
    : null;
  if (taskId && !task) return res.status(404).json({ error: '推荐任务不存在或已失效' });

  const mode = task ? 'category' : ['category', 'random', 'wrong', 'mine', 'favorite'].includes(req.body?.mode) ? req.body.mode : 'random';
  const count = task ? task.count : Math.min(50, Math.max(1, Number(req.body?.count) || 10));
  const category = task ? task.category : req.body?.category ? String(req.body.category) : null;

  let rows;
  if (mode === 'wrong') {
    rows = db
      .prepare(
        `SELECT q.* FROM wrongbook w
         JOIN questions q ON q.id = w.questionId
         WHERE w.userId = ? AND w.mastered = 0 AND q.status = 'published'
           AND (q.visibility = 'public' OR q.ownerId = ?)
         ORDER BY RANDOM() LIMIT ?`,
      )
      .all(req.user.id, req.user.id, count);
    if (!rows.length) return res.status(400).json({ error: '暂时没有未掌握的错题' });
  } else if (mode === 'mine') {
    rows = db
      .prepare(
        `SELECT * FROM questions
         WHERE ownerId = ? AND visibility = 'private' AND status = 'published'
         ORDER BY RANDOM() LIMIT ?`,
      )
      .all(req.user.id, count);
    if (!rows.length) return res.status(400).json({ error: '我的题库还没有已上架的题目' });
  } else if (mode === 'favorite') {
    rows = db
      .prepare(
        `SELECT q.* FROM favorites f
         JOIN questions q ON q.id = f.questionId
         WHERE f.userId = ? AND q.status = 'published'
           AND (q.visibility = 'public' OR q.ownerId = ?)
         ORDER BY RANDOM() LIMIT ?`,
      )
      .all(req.user.id, req.user.id, count);
    if (!rows.length) return res.status(400).json({ error: '还没有可练习的收藏题' });
  } else {
    const where = ["status = 'published'", "(visibility = 'public' OR ownerId = ?)"];
    const params = [req.user.id];
    if (mode === 'category') {
      if (!category) return res.status(400).json({ error: '请选择分类' });
      where.push('category = ?');
      params.push(category);
    }
    rows = db
      .prepare(`SELECT * FROM questions WHERE ${where.join(' AND ')} ORDER BY RANDOM() LIMIT ?`)
      .all(...params, count);
    if (!rows.length) return res.status(400).json({ error: '该范围内暂时没有题目' });
  }

  const questionIds = rows.map((row) => row.id);
  const result = db
    .prepare('INSERT INTO sessions (userId, mode, category, questionIds, total, taskId) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user.id, mode, category, JSON.stringify(questionIds), rows.length, taskId);

  res.status(201).json({
    session: {
      id: Number(result.lastInsertRowid),
      mode,
      category,
      total: rows.length,
      taskId,
      startedAt: new Date().toISOString(),
    },
    questions: rows.map(toPublicQuestion),
  });
});

router.post('/submit', async (req, res) => {
  const sessionId = Number(req.body?.sessionId);
  if (!sessionId) return res.status(400).json({ error: '缺少 sessionId' });

  const session = db.prepare('SELECT * FROM sessions WHERE id = ? AND userId = ?').get(sessionId, req.user.id);
  if (!session) return res.status(404).json({ error: '练习会话不存在' });
  if (session.submittedAt) return res.status(409).json({ error: '该练习已提交，不能重复提交' });

  const rawAnswers = req.body?.answers;
  const answerMap = {};
  if (Array.isArray(rawAnswers)) {
    for (const item of rawAnswers) {
      if (item && item.questionId !== undefined) answerMap[Number(item.questionId)] = item.answer;
    }
  } else if (rawAnswers && typeof rawAnswers === 'object') {
    for (const [key, value] of Object.entries(rawAnswers)) answerMap[Number(key)] = value;
  }

  const ids = JSON.parse(session.questionIds);
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT * FROM questions WHERE id IN (${placeholders})`).all(...ids);
  const byId = new Map(rows.map((row) => [row.id, row]));
  if (rows.length !== ids.length) return res.status(409).json({ error: '题目已发生变化，请重新开始练习' });

  const questions = ids.map((id) => byId.get(id));
  const graded = gradeQuestions(questions, answerMap);

  const shortItems = [];
  graded.forEach((item, index) => {
    if (item.question.type !== 'short') return;
    item.isCorrect = false;
    item.needsReview = item.userAnswer.length > 0;
    if (!item.needsReview) return;
    shortItems.push({
      gradedIndex: index,
      stem: item.question.stem,
      reference: item.question.answer.join('\n'),
      userAnswer: item.userAnswer.join('\n'),
    });
  });

  if (shortItems.length) {
    try {
      const verdicts = await gradeShortAnswers(shortItems, { userId: req.user.id });
      shortItems.forEach((item, index) => {
        if (!verdicts.has(index)) return;
        graded[item.gradedIndex].isCorrect = verdicts.get(index);
        graded[item.gradedIndex].needsReview = false;
      });
    } catch {
      // AI 不可用时保留“待自评”，由学生对照参考答案手动判断
    }
  }

  const correctCount = graded.filter((item) => item.isCorrect).length;
  const correctRate = questions.length ? Number((correctCount / questions.length).toFixed(4)) : 0;
  const durationSec = Math.max(0, Math.round((Date.now() - parseSqliteDate(session.startedAt).getTime()) / 1000));

  const insertAnswer = db.prepare(
    'INSERT INTO answers (sessionId, userId, questionId, userAnswer, isCorrect, needsReview) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const upsertWrong = db.prepare(
    `INSERT INTO wrongbook (userId, questionId, wrongCount, mastered, lastWrongAt)
     VALUES (?, ?, 1, 0, datetime('now'))
     ON CONFLICT(userId, questionId) DO UPDATE SET
       wrongCount = wrongCount + 1, mastered = 0,
       lastWrongAt = datetime('now'), updatedAt = datetime('now')`,
  );
  const markMastered = db.prepare(
    "UPDATE wrongbook SET mastered = 1, updatedAt = datetime('now') WHERE userId = ? AND questionId = ?",
  );

  transaction(() => {
    for (const item of graded) {
      insertAnswer.run(
        sessionId,
        req.user.id,
        item.question.id,
        JSON.stringify(item.userAnswer),
        item.isCorrect ? 1 : 0,
        item.needsReview ? 1 : 0,
      );
      if (item.needsReview) continue;
      if (item.isCorrect) markMastered.run(req.user.id, item.question.id);
      else upsertWrong.run(req.user.id, item.question.id);
    }
    db.prepare(
      `UPDATE sessions SET correctCount = ?, correctRate = ?, durationSec = ?, submittedAt = datetime('now')
       WHERE id = ?`,
    ).run(correctCount, correctRate, durationSec, sessionId);
  });

  res.json(buildResult(sessionId, req.user.id));
});

router.patch('/:sessionId/answers/:questionId', (req, res) => {
  const sessionId = Number(req.params.sessionId);
  const questionId = Number(req.params.questionId);
  if (typeof req.body?.isCorrect !== 'boolean') {
    return res.status(400).json({ error: '请明确选择答对或答错' });
  }

  const session = db.prepare('SELECT * FROM sessions WHERE id = ? AND userId = ?').get(sessionId, req.user.id);
  if (!session) return res.status(404).json({ error: '练习会话不存在' });
  if (!session.submittedAt) return res.status(400).json({ error: '交卷后才能自评' });

  const answer = db
    .prepare('SELECT * FROM answers WHERE sessionId = ? AND userId = ? AND questionId = ?')
    .get(sessionId, req.user.id, questionId);
  if (!answer) return res.status(404).json({ error: '作答记录不存在' });
  if (!answer.needsReview) return res.status(409).json({ error: '该题不需要自评或已经完成自评' });

  const isCorrect = req.body.isCorrect ? 1 : 0;
  transaction(() => {
    db.prepare('UPDATE answers SET isCorrect = ?, needsReview = 0 WHERE id = ? AND needsReview = 1').run(isCorrect, answer.id);

    if (isCorrect) {
      db.prepare("UPDATE wrongbook SET mastered = 1, updatedAt = datetime('now') WHERE userId = ? AND questionId = ?")
        .run(req.user.id, questionId);
    } else {
      db.prepare(
        `INSERT INTO wrongbook (userId, questionId, wrongCount, mastered, lastWrongAt)
         VALUES (?, ?, 1, 0, datetime('now'))
         ON CONFLICT(userId, questionId) DO UPDATE SET
           wrongCount = wrongCount + 1, mastered = 0,
           lastWrongAt = datetime('now'), updatedAt = datetime('now')`,
      ).run(req.user.id, questionId);
    }

    const totals = db
      .prepare('SELECT COUNT(*) AS total, COALESCE(SUM(isCorrect), 0) AS correct FROM answers WHERE sessionId = ?')
      .get(sessionId);
    const correctRate = totals.total ? Number((totals.correct / totals.total).toFixed(4)) : 0;
    db.prepare('UPDATE sessions SET correctCount = ?, correctRate = ? WHERE id = ?')
      .run(totals.correct, correctRate, sessionId);
  });

  res.json(buildResult(sessionId, req.user.id));
});

router.get('/recommendations', (req, res) => {
  const tasks = db
    .prepare('SELECT * FROM study_tasks WHERE userId = ? OR userId IS NULL ORDER BY id DESC LIMIT 10')
    .all(req.user.id)
    .map((task) => {
      const completion = db
        .prepare(
          `SELECT id, correctRate, submittedAt FROM sessions
           WHERE taskId = ? AND userId = ? AND submittedAt IS NOT NULL ORDER BY id DESC LIMIT 1`,
        )
        .get(task.id, req.user.id);
      return { ...task, completed: Boolean(completion), completion: completion || null };
    });

  const wrongCount = db
    .prepare(
      `SELECT COUNT(*) AS count FROM wrongbook w JOIN questions q ON q.id = w.questionId
       WHERE w.userId = ? AND w.mastered = 0 AND q.status = 'published'
         AND (q.visibility = 'public' OR q.ownerId = ?)`,
    )
    .get(req.user.id, req.user.id).count;
  const weak = db
    .prepare(
      `SELECT q.category, COUNT(*) AS total, COALESCE(SUM(a.isCorrect), 0) AS correct
       FROM answers a JOIN questions q ON q.id = a.questionId
       WHERE a.userId = ? AND date(a.answeredAt) >= date('now', '-29 days')
       GROUP BY q.category HAVING COUNT(*) >= 3
       ORDER BY 1.0 * COALESCE(SUM(a.isCorrect), 0) / COUNT(*) ASC, COUNT(*) DESC LIMIT 1`,
    )
    .get(req.user.id);

  const suggestions = [];
  if (wrongCount) {
    suggestions.push({ mode: 'wrong', count: Math.min(10, wrongCount), title: '今日错题复习', reason: `还有 ${wrongCount} 道未掌握错题` });
  }
  if (weak) {
    const rate = Math.round((weak.correct / weak.total) * 100);
    suggestions.push({ mode: 'category', category: weak.category, count: 10, title: `强化「${weak.category}」`, reason: `近 30 天作答 ${weak.total} 次，正确率 ${rate}%` });
  }
  if (!suggestions.length) suggestions.push({ mode: 'random', count: 10, title: '今日综合练习', reason: '先完成一组练习，再生成更准确的推荐' });

  res.json({ tasks, suggestions: suggestions.slice(0, 2) });
});

router.get('/history', (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, mode, category, total, correctCount, correctRate, durationSec, startedAt, submittedAt
       FROM sessions WHERE userId = ? ORDER BY id DESC LIMIT 20`,
    )
    .all(req.user.id);
  res.json({ items: rows });
});

router.get('/:id', (req, res) => {
  const session = db
    .prepare('SELECT * FROM sessions WHERE id = ? AND userId = ?')
    .get(Number(req.params.id), req.user.id);
  if (!session) return res.status(404).json({ error: '练习会话不存在' });

  if (session.submittedAt) {
    return res.json(buildResult(session.id, req.user.id));
  }

  const ids = JSON.parse(session.questionIds);
  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT * FROM questions WHERE id IN (${placeholders})`).all(...ids);
  const byId = new Map(rows.map((row) => [row.id, row]));
  res.json({
    session: {
      id: session.id,
      mode: session.mode,
      category: session.category,
      total: session.total,
      startedAt: session.startedAt,
      submittedAt: null,
    },
    questions: ids.map((id) => toPublicQuestion(byId.get(id))).filter(Boolean),
  });
});

export { buildResult };
export default router;
