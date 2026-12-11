import { Router } from 'express';
import { db, transaction } from '../db/sqlite.js';
import { requireAdmin, requireAuth, hashPassword } from '../auth.js';
import { toFullQuestion } from '../judge.js';
import { validateQuestionInput } from '../validate.js';
import { getLearningDetail } from '../services/learning.js';
import { buildResult } from './practice.js';

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/questions', (req, res) => {
  const scope = ['public', 'private', 'all'].includes(String(req.query.scope)) ? String(req.query.scope) : 'all';
  const where = [];
  const params = [];

  if (scope !== 'all') {
    where.push('q.visibility = ?');
    params.push(scope);
  }
  if (req.query.ownerId) {
    where.push('q.ownerId = ?');
    params.push(Number(req.query.ownerId));
  }
  if (req.query.status && ['draft', 'published', 'hidden', 'disabled'].includes(String(req.query.status))) {
    where.push('q.status = ?');
    params.push(String(req.query.status));
  }
  if (req.query.category) {
    where.push('q.category = ?');
    params.push(String(req.query.category));
  }
  if (req.query.search) {
    where.push('q.stem LIKE ?');
    params.push(`%${String(req.query.search).slice(0, 80)}%`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT q.*, u.username AS ownerName
       FROM questions q LEFT JOIN users u ON u.id = q.ownerId
       ${clause}
       ORDER BY q.id DESC LIMIT 300`,
    )
    .all(...params);

  res.json({ items: rows.map((row) => ({ ...toFullQuestion(row), ownerName: row.ownerName })) });
});

router.post('/questions', (req, res) => {
  const checked = validateQuestionInput(req.body);
  if (!checked.ok) return res.status(400).json({ error: checked.errors.join('；'), errors: checked.errors });
  const q = checked.question;
  const status = req.body?.status === 'published' ? 'published' : 'hidden';
  try {
    const result = db
      .prepare(
        `INSERT INTO questions
         (ownerId, visibility, type, stem, options, answer, analysis, category, difficulty,
          status, source, aiGenerated, qualityStatus, createdBy)
         VALUES (NULL, 'public', ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 0, 'approved', ?)`,
      )
      .run(
        q.type,
        q.stem,
        JSON.stringify(q.options),
        JSON.stringify(q.answer),
        q.analysis,
        q.category,
        q.difficulty,
        status,
        req.user.id,
      );
    res.status(201).json({
      question: toFullQuestion(db.prepare('SELECT * FROM questions WHERE id = ?').get(Number(result.lastInsertRowid))),
    });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: '公共题库中已存在相同题干' });
    throw error;
  }
});

router.put('/questions/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '题目不存在' });
  if (existing.visibility !== 'public') return res.status(403).json({ error: '学生私有题不可直接编辑' });

  const checked = validateQuestionInput(req.body);
  if (!checked.ok) return res.status(400).json({ error: checked.errors.join('；'), errors: checked.errors });
  const q = checked.question;
  try {
    db.prepare(
      `UPDATE questions SET type = ?, stem = ?, options = ?, answer = ?, analysis = ?,
         category = ?, difficulty = ?, updatedAt = datetime('now')
       WHERE id = ?`,
    ).run(
      q.type,
      q.stem,
      JSON.stringify(q.options),
      JSON.stringify(q.answer),
      q.analysis,
      q.category,
      q.difficulty,
      id,
    );
    res.json({ question: toFullQuestion(db.prepare('SELECT * FROM questions WHERE id = ?').get(id)) });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: '公共题库中已存在相同题干' });
    throw error;
  }
});

router.patch('/questions/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '');
  if (!['published', 'hidden', 'disabled'].includes(status)) {
    return res.status(400).json({ error: '状态不合法' });
  }
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '题目不存在' });
  if (existing.visibility === 'private' && status !== 'disabled') {
    return res.status(403).json({ error: '学生私有题只能禁用' });
  }
  db.prepare("UPDATE questions SET status = ?, updatedAt = datetime('now') WHERE id = ?").run(status, id);
  res.json({ ok: true, status });
});

router.patch('/questions/:id/review', (req, res) => {
  const id = Number(req.params.id);
  const qualityStatus = String(req.body?.qualityStatus || req.body?.status || '');
  if (!['approved', 'rejected'].includes(qualityStatus)) {
    return res.status(400).json({ error: '复核状态不合法' });
  }
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '题目不存在' });
  if (existing.visibility !== 'public') return res.status(400).json({ error: '只有公共题需要复核' });
  db.prepare("UPDATE questions SET qualityStatus = ?, updatedAt = datetime('now') WHERE id = ?").run(qualityStatus, id);
  res.json({ ok: true, qualityStatus });
});

router.delete('/questions/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '题目不存在' });

  const removed = transaction(() => {
    const answers = db.prepare('SELECT COUNT(*) AS count FROM answers WHERE questionId = ?').get(id).count;
    const wrongs = db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE questionId = ?').get(id).count;
    db.prepare('DELETE FROM questions WHERE id = ?').run(id);
    return { answers, wrongs };
  });
  res.json({ ok: true, removed });
});

router.post('/questions/batch', (req, res) => {
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const ids = [...new Set(rawIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))].slice(0, 500);
  if (!ids.length) return res.status(400).json({ error: '请至少选择一道题' });

  const action = String(req.body?.action || '');
  if (!['publish', 'unpublish', 'disable', 'category', 'delete'].includes(action)) {
    return res.status(400).json({ error: '不支持的批量操作' });
  }
  const category = action === 'category' ? String(req.body?.category || '').trim() : '';
  if (action === 'category' && !category) return res.status(400).json({ error: '请填写统一分类' });
  if (category.length > 40) return res.status(400).json({ error: '分类名不能超过 40 个字符' });

  const placeholders = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT id, visibility FROM questions WHERE id IN (${placeholders})`).all(...ids);
  if (!rows.length) return res.status(404).json({ error: '题目不存在' });

  const updateStatus = db.prepare("UPDATE questions SET status = ?, updatedAt = datetime('now') WHERE id = ?");
  const updateCategory = db.prepare("UPDATE questions SET category = ?, updatedAt = datetime('now') WHERE id = ?");
  const statusMap = { publish: 'published', unpublish: 'hidden', disable: 'disabled' };

  let updated = 0;
  let skipped = 0;
  let deleted = 0;
  let removedAnswers = 0;
  let removedWrongs = 0;
  db.transaction(() => {
    for (const row of rows) {
      if (action === 'delete') {
        removedAnswers += db.prepare('SELECT COUNT(*) AS count FROM answers WHERE questionId = ?').get(row.id).count;
        removedWrongs += db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE questionId = ?').get(row.id).count;
        db.prepare('DELETE FROM questions WHERE id = ?').run(row.id);
        deleted += 1;
        continue;
      }
      // 学生私有题管理员只能禁用，与单题操作保持一致
      if (row.visibility === 'private' && action !== 'disable') {
        skipped += 1;
        continue;
      }
      if (action === 'category') updateCategory.run(category, row.id);
      else updateStatus.run(statusMap[action], row.id);
      updated += 1;
    }
  })();

  res.json({ ok: true, updated, skipped, deleted, removedAnswers, removedWrongs, notFound: ids.length - rows.length });
});

router.post('/questions/:id/promote', (req, res) => {
  const id = Number(req.params.id);
  const source = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
  if (!source) return res.status(404).json({ error: '题目不存在' });
  if (source.visibility !== 'private') return res.status(400).json({ error: '只有学生私有题可以收录' });

  try {
    const result = db
      .prepare(
        `INSERT INTO questions
         (ownerId, visibility, type, stem, options, answer, analysis, category, difficulty,
          status, source, aiGenerated, qualityStatus, contributedBy, createdBy)
         VALUES (NULL, 'public', ?, ?, ?, ?, ?, ?, ?, 'hidden', 'promoted', ?, 'approved', ?, ?)`,
      )
      .run(
        source.type,
        source.stem,
        source.options,
        source.answer,
        source.analysis,
        source.category,
        source.difficulty,
        source.aiGenerated,
        source.ownerId,
        req.user.id,
      );
    res.status(201).json({
      question: toFullQuestion(db.prepare('SELECT * FROM questions WHERE id = ?').get(Number(result.lastInsertRowid))),
    });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: '公共题库中已存在相同题干' });
    throw error;
  }
});

function findStudent(id) {
  return db.prepare("SELECT * FROM users WHERE id = ? AND role = 'student'").get(Number(id));
}

function rateOf(correct, total) {
  return total ? Number((correct / total).toFixed(4)) : 0;
}

function studentTotals(userId) {
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(isCorrect), 0) AS correct
       FROM answers WHERE userId = ?`,
    )
    .get(userId);
  const sessionCount = db
    .prepare('SELECT COUNT(*) AS count FROM sessions WHERE userId = ? AND submittedAt IS NOT NULL')
    .get(userId).count;
  const wrong = db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE userId = ?').get(userId).count;
  const mastered = db
    .prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE userId = ? AND mastered = 1')
    .get(userId).count;

  return {
    total: totals.total,
    correct: totals.correct,
    rate: rateOf(totals.correct, totals.total),
    sessionCount,
    wrong,
    mastered,
    unmastered: Math.max(0, wrong - mastered),
  };
}

function studentCategories(userId) {
  return db
    .prepare(
      `SELECT q.category, COUNT(*) AS total, COALESCE(SUM(a.isCorrect), 0) AS correct
       FROM answers a JOIN questions q ON q.id = a.questionId
       WHERE a.userId = ?
       GROUP BY q.category
       ORDER BY total DESC`,
    )
    .all(userId)
    .map((row) => ({ ...row, rate: rateOf(row.correct, row.total) }));
}

router.get('/students', (req, res) => {
  const where = ["u.role = 'student'"];
  const params = [];

  if (req.query.search) {
    where.push('u.username LIKE ?');
    params.push(`%${String(req.query.search).slice(0, 40)}%`);
  }
  if (['active', 'disabled'].includes(String(req.query.status))) {
    where.push('u.status = ?');
    params.push(String(req.query.status));
  }

  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.status, u.createdAt,
         (SELECT COUNT(*) FROM sessions s WHERE s.userId = u.id AND s.submittedAt IS NOT NULL) AS sessionCount,
         (SELECT COUNT(*) FROM answers a WHERE a.userId = u.id) AS answered,
         (SELECT COALESCE(SUM(a.isCorrect), 0) FROM answers a WHERE a.userId = u.id) AS correct,
         (SELECT COUNT(*) FROM wrongbook w WHERE w.userId = u.id) AS wrongCount,
         (SELECT COUNT(*) FROM wrongbook w WHERE w.userId = u.id AND w.mastered = 1) AS masteredCount,
         (SELECT COUNT(*) FROM questions q WHERE q.ownerId = u.id) AS privateQuestions,
         (SELECT MAX(a.answeredAt) FROM answers a WHERE a.userId = u.id) AS lastActiveAt
       FROM users u
       WHERE ${where.join(' AND ')}
       ORDER BY u.id DESC LIMIT 300`,
    )
    .all(...params)
    .map((row) => ({ ...row, rate: rateOf(row.correct, row.answered) }));

  res.json({ items: rows });
});

router.post('/students', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  if (!/^[\w\u4e00-\u9fa5]{3,20}$/.test(username)) {
    return res.status(400).json({ error: '用户名需为 3-20 位字母、数字、下划线或中文' });
  }
  if (password.length < 6) return res.status(400).json({ error: '密码至少 6 位' });
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
    return res.status(409).json({ error: '用户名已存在' });
  }

  const result = db
    .prepare("INSERT INTO users (username, password, role) VALUES (?, ?, 'student')")
    .run(username, hashPassword(password));
  const student = db
    .prepare('SELECT id, username, role, status, createdAt FROM users WHERE id = ?')
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ student });
});

router.patch('/students/:id/status', (req, res) => {
  const student = findStudent(req.params.id);
  if (!student) return res.status(404).json({ error: '学生账号不存在' });
  const status = String(req.body?.status || '');
  if (!['active', 'disabled'].includes(status)) return res.status(400).json({ error: '状态不合法' });

  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, student.id);
  if (status === 'disabled') db.prepare('DELETE FROM auth_tokens WHERE userId = ?').run(student.id);
  res.json({ ok: true, status });
});

router.delete('/students/:id', (req, res) => {
  const student = findStudent(req.params.id);
  if (!student) return res.status(404).json({ error: '学生账号不存在' });

  const removed = {
    questions: db.prepare('SELECT COUNT(*) AS count FROM questions WHERE ownerId = ?').get(student.id).count,
    sessions: db.prepare('SELECT COUNT(*) AS count FROM sessions WHERE userId = ?').get(student.id).count,
    answers: db.prepare('SELECT COUNT(*) AS count FROM answers WHERE userId = ?').get(student.id).count,
    wrongs: db.prepare('SELECT COUNT(*) AS count FROM wrongbook WHERE userId = ?').get(student.id).count,
  };

  transaction(() => {
    // 先删私有题，题目的作答记录、错题本、AI 讲解随外键级联清理；
    // 再删账号，会话、令牌、导入任务、AI 报告等随 users 级联删除。
    db.prepare('DELETE FROM questions WHERE ownerId = ?').run(student.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(student.id);
  });

  res.json({ ok: true, removed });
});

router.patch('/students/:id/password', (req, res) => {
  const student = findStudent(req.params.id);
  if (!student) return res.status(404).json({ error: '学生账号不存在' });
  const password = String(req.body?.password || '');
  if (password.length < 6) return res.status(400).json({ error: '密码至少 6 位' });

  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashPassword(password), student.id);
  db.prepare('DELETE FROM auth_tokens WHERE userId = ?').run(student.id);
  res.json({ ok: true });
});

router.get('/students/:id/overview', (req, res) => {
  const student = findStudent(req.params.id);
  if (!student) return res.status(404).json({ error: '学生账号不存在' });

  const last7Days = db
    .prepare(
      `SELECT date(answeredAt) AS day, COUNT(*) AS total, COALESCE(SUM(isCorrect), 0) AS correct
       FROM answers
       WHERE userId = ? AND date(answeredAt) >= date('now', '-6 days')
       GROUP BY day ORDER BY day ASC`,
    )
    .all(student.id)
    .map((row) => ({ ...row, rate: rateOf(row.correct, row.total) }));

  res.json({
    student: {
      id: student.id,
      username: student.username,
      status: student.status,
      createdAt: student.createdAt,
    },
    totals: studentTotals(student.id),
    byCategory: studentCategories(student.id),
    last7Days,
  });
});

router.get('/students/:id/sessions', (req, res) => {
  const student = findStudent(req.params.id);
  if (!student) return res.status(404).json({ error: '学生账号不存在' });

  const rows = db
    .prepare(
      `SELECT id, mode, category, total, correctCount, correctRate, durationSec, startedAt, submittedAt
       FROM sessions
       WHERE userId = ? AND submittedAt IS NOT NULL
       ORDER BY id DESC LIMIT 20`,
    )
    .all(student.id);
  res.json({ items: rows });
});

router.get('/students/:id/detail', (req, res) => {
  const student = findStudent(req.params.id);
  if (!student) return res.status(404).json({ error: '学生账号不存在' });
  const days = Number(req.query.days || 30);
  if (![7, 30].includes(days)) return res.status(400).json({ error: 'days 仅支持 7 或 30' });
  res.json({
    student: { id: student.id, username: student.username, status: student.status, createdAt: student.createdAt },
    ...getLearningDetail(student.id, days),
  });
});

router.get('/students/:id/sessions/:sessionId', (req, res) => {
  const student = findStudent(req.params.id);
  if (!student) return res.status(404).json({ error: '学生账号不存在' });
  const result = buildResult(Number(req.params.sessionId), student.id);
  if (!result?.session?.submittedAt) return res.status(404).json({ error: '练习记录不存在' });
  res.json(result);
});

router.post('/recommendations', (req, res) => {
  const userId = req.body?.userId ? Number(req.body.userId) : null;
  const category = String(req.body?.category || '').trim().slice(0, 40);
  const count = Number(req.body?.count || 10);
  const note = String(req.body?.note || '').trim().slice(0, 200);
  if (!category) return res.status(400).json({ error: '请选择推荐分类' });
  if (!Number.isInteger(count) || count < 1 || count > 50) return res.status(400).json({ error: '题量需为 1–50' });
  if (userId && !findStudent(userId)) return res.status(404).json({ error: '学生账号不存在' });
  const available = db
    .prepare("SELECT COUNT(*) AS count FROM questions WHERE visibility = 'public' AND status = 'published' AND category = ?")
    .get(category).count;
  if (!available) return res.status(400).json({ error: '该分类没有已上架的公共题' });

  const result = db
    .prepare('INSERT INTO study_tasks (userId, category, count, note, createdBy) VALUES (?, ?, ?, ?, ?)')
    .run(userId, category, Math.min(count, available), note, req.user.id);
  const task = db.prepare('SELECT * FROM study_tasks WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ task });
});

export default router;
