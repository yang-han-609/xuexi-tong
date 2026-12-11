import { Router } from 'express';
import { db } from '../db/sqlite.js';
import { requireAdmin, requireAuth, requireStudent } from '../auth.js';
import { hydrateQuestion, toFullQuestion } from '../judge.js';
import {
  AiUnavailableError,
  aiStatus,
  deleteModel,
  explainQuestion,
  generateQuestions,
  listModels,
  saveModel,
  setDefaultModel,
  streamChat,
  testModel,
} from '../ai/index.js';

export const studentAiRouter = Router();
studentAiRouter.use(requireAuth, requireStudent);

function getVisibleQuestion(userId, questionId) {
  const row = db
    .prepare(
      `SELECT * FROM questions
       WHERE id = ? AND (visibility = 'public' OR ownerId = ?)`,
    )
    .get(Number(questionId), userId);
  return row ? hydrateQuestion(row) : null;
}

function getSubmittedAnswer(userId, questionId) {
  return db
    .prepare(
      `SELECT a.userAnswer FROM answers a
       JOIN sessions s ON s.id = a.sessionId
       WHERE a.userId = ? AND a.questionId = ? AND s.submittedAt IS NOT NULL
       ORDER BY a.id DESC LIMIT 1`,
    )
    .get(userId, Number(questionId));
}

studentAiRouter.get('/status', (req, res) => {
  res.json(aiStatus());
});

studentAiRouter.post('/explain', async (req, res) => {
  const question = getVisibleQuestion(req.user.id, req.body?.questionId);
  if (!question) return res.status(404).json({ error: '题目不存在或不可见' });
  const submitted = getSubmittedAnswer(req.user.id, question.id);
  if (!submitted) return res.status(403).json({ error: '交卷后才能查看 AI 讲解' });

  try {
    const result = await explainQuestion(question, {
      modelId: req.body?.modelId,
      userId: req.user.id,
    });
    res.json(result);
  } catch (error) {
    const status = error instanceof AiUnavailableError ? 503 : 502;
    res.status(status).json({ error: error.message || 'AI 讲解失败' });
  }
});

studentAiRouter.post('/chat', async (req, res) => {
  const question = getVisibleQuestion(req.user.id, req.body?.questionId);
  if (!question) return res.status(404).json({ error: '题目不存在或不可见' });

  const submitted = getSubmittedAnswer(req.user.id, question.id);
  const history = Array.isArray(req.body?.messages)
    ? req.body.messages
        .filter((message) => message && ['user', 'assistant'].includes(message.role))
        .map((message) => ({ role: message.role, content: String(message.content || '').slice(0, 2000) }))
        .filter((message) => message.content)
        .slice(-10)
    : [];

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const send = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const result = await streamChat({
      question,
      allowAnswer: Boolean(submitted),
      userAnswer: submitted ? JSON.parse(submitted.userAnswer) : [],
      history,
      modelId: req.body?.modelId,
      userId: req.user.id,
      signal: controller.signal,
      onDelta: (text) => send('delta', { text }),
    });
    send('done', { text: result.text, model: result.model.name });
  } catch (error) {
    if (!controller.signal.aborted) {
      send('error', { message: error.message || 'AI 答疑失败' });
    }
  } finally {
    res.end();
  }
});

export const adminAiRouter = Router();
adminAiRouter.use(requireAuth, requireAdmin);

adminAiRouter.get('/models', (req, res) => {
  res.json({ items: listModels(), status: aiStatus() });
});

adminAiRouter.post('/models', (req, res) => {
  try {
    const model = saveModel(req.body);
    res.status(201).json({ model });
  } catch (error) {
    res.status(400).json({ error: error.message || '保存模型失败' });
  }
});

adminAiRouter.put('/models/:id', (req, res) => {
  try {
    const model = saveModel(req.body, Number(req.params.id));
    res.json({ model });
  } catch (error) {
    res.status(400).json({ error: error.message || '保存模型失败' });
  }
});

adminAiRouter.delete('/models/:id', (req, res) => {
  try {
    deleteModel(Number(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: error.message || '删除模型失败' });
  }
});

adminAiRouter.post('/models/:id/test', async (req, res) => {
  try {
    const result = await testModel(Number(req.params.id), req.user.id);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message || '测试失败' });
  }
});

adminAiRouter.patch('/models/:id/default', (req, res) => {
  try {
    setDefaultModel(Number(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: error.message || '设置默认模型失败' });
  }
});

adminAiRouter.post('/generate', async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (text.length < 20) return res.status(400).json({ error: '请粘贴至少 20 字的资料' });
  try {
    const result = await generateQuestions(text, req.body?.count, {
      modelId: req.body?.modelId,
      userId: req.user.id,
    });
    res.json(result);
  } catch (error) {
    res.status(502).json({ error: error.message || 'AI 出题失败' });
  }
});

adminAiRouter.get('/logs', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM ai_logs ORDER BY id DESC LIMIT 50')
    .all();
  res.json({ items: rows });
});

export function hydrateForAi(row) {
  return toFullQuestion(row);
}
