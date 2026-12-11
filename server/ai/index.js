import { db, transaction } from '../db/sqlite.js';
import { validateQuestionInput } from '../validate.js';
import { decryptSecret, encryptSecret, maskSecret, secretReady } from './crypto.js';
import { callModel, streamModel } from './providers.js';
import {
  buildChatMessages,
  buildEnrichMessages,
  buildExplainMessages,
  buildExtractMessages,
  buildGenerateMessages,
  buildGradeShortMessages,
} from './prompts.js';

export class AiUnavailableError extends Error {}

function parseModel(row) {
  if (!row) return null;
  return {
    ...row,
    purposes: JSON.parse(row.purposes || '[]'),
    supportsJson: Boolean(row.supportsJson),
    enabled: Boolean(row.enabled),
    isDefault: Boolean(row.isDefault),
  };
}

export function toPublicModel(model) {
  if (!model) return null;
  return {
    id: model.id,
    name: model.name,
    provider: model.provider,
    baseUrl: model.baseUrl,
    modelId: model.modelId,
    temperature: model.temperature,
    maxTokens: model.maxTokens,
    timeoutMs: model.timeoutMs,
    purposes: model.purposes,
    supportsJson: model.supportsJson,
    enabled: model.enabled,
    isDefault: model.isDefault,
    apiKeyMasked: maskSecret(model.apiKey),
    hasKey: Boolean(model.apiKey),
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

export function listModels() {
  return db
    .prepare('SELECT * FROM ai_models ORDER BY isDefault DESC, id ASC')
    .all()
    .map(parseModel)
    .map(toPublicModel);
}

function getModelById(id) {
  const row = db.prepare('SELECT * FROM ai_models WHERE id = ?').get(Number(id));
  if (!row) return null;
  const model = parseModel(row);
  model.apiKey = decryptSecret(model.apiKey);
  return model;
}

export function getDefaultModel(purpose = 'chat') {
  const models = db
    .prepare('SELECT * FROM ai_models WHERE enabled = 1 ORDER BY isDefault DESC, id ASC')
    .all()
    .map(parseModel);

  const model =
    models.find((item) => item.isDefault && item.purposes.includes(purpose)) ||
    models.find((item) => item.purposes.includes(purpose)) ||
    models.find((item) => item.isDefault) ||
    models[0] ||
    null;

  if (!model) return null;
  try {
    model.apiKey = decryptSecret(model.apiKey);
  } catch {
    throw new AiUnavailableError('API Key 无法解密，请在管理端重新填写该模型的 API Key');
  }
  return model;
}

function resolveModel(modelId, purpose) {
  if (modelId) {
    const model = getModelById(modelId);
    if (!model || !model.enabled) throw new AiUnavailableError('所选模型不存在或已停用');
    return model;
  }
  const model = getDefaultModel(purpose);
  if (!model) throw new AiUnavailableError('尚未配置可用的 AI 模型');
  return model;
}

function ensureDefault() {
  const current = db.prepare('SELECT id FROM ai_models WHERE isDefault = 1 AND enabled = 1').get();
  if (current) return;
  const first = db.prepare('SELECT id FROM ai_models WHERE enabled = 1 ORDER BY id ASC LIMIT 1').get();
  if (first) {
    transaction(() => {
      db.prepare('UPDATE ai_models SET isDefault = 0').run();
      db.prepare('UPDATE ai_models SET isDefault = 1 WHERE id = ?').run(first.id);
    });
  }
}

export function setDefaultModel(id) {
  const model = db.prepare('SELECT id FROM ai_models WHERE id = ?').get(Number(id));
  if (!model) throw new AiUnavailableError('模型不存在');
  transaction(() => {
    db.prepare('UPDATE ai_models SET isDefault = 0').run();
    db.prepare('UPDATE ai_models SET isDefault = 1 WHERE id = ?').run(Number(id));
  });
}

export function saveModel(input, id = null) {
  const provider = ['openai', 'anthropic', 'gemini'].includes(input?.provider) ? input.provider : 'openai';
  const name = String(input?.name || '').trim().slice(0, 60);
  const baseUrl = String(input?.baseUrl || '').trim().replace(/\/+$/, '');
  const modelId = String(input?.modelId || '').trim().slice(0, 120);
  if (!name) throw new AiUnavailableError('请填写模型名称');
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) throw new AiUnavailableError('Base URL 必须以 http:// 或 https:// 开头');
  if (!modelId) throw new AiUnavailableError('请填写模型 ID');

  const purposes = Array.isArray(input?.purposes)
    ? [...new Set(input.purposes.filter((item) => ['explain', 'chat', 'generate'].includes(item)))]
    : ['explain', 'chat'];
  if (!purposes.length) purposes.push('explain', 'chat');

  const supportsJson = input?.supportsJson ? 1 : 0;
  const enabled = input?.enabled === false ? 0 : 1;
  const temperature = Math.min(2, Math.max(0, Number(input?.temperature ?? 0.7)));
  const maxTokens = Math.min(8000, Math.max(64, Number(input?.maxTokens ?? 1200)));
  const timeoutMs = Math.min(180000, Math.max(5000, Number(input?.timeoutMs ?? 60000)));

  let rawKey = input?.apiKey;
  if (rawKey && String(rawKey).includes('****')) rawKey = undefined;

  if (id) {
    const existing = db.prepare('SELECT * FROM ai_models WHERE id = ?').get(Number(id));
    if (!existing) throw new AiUnavailableError('模型不存在');
    if (rawKey && !secretReady()) throw new AiUnavailableError('请先配置 AI_SECRET 再保存 API Key');
    const encryptedKey = rawKey ? encryptSecret(rawKey) : existing.apiKey;

    db.prepare(
      `UPDATE ai_models SET name = ?, provider = ?, baseUrl = ?, apiKey = ?, modelId = ?,
         temperature = ?, maxTokens = ?, timeoutMs = ?, purposes = ?, supportsJson = ?, enabled = ?,
         updatedAt = datetime('now')
       WHERE id = ?`,
    ).run(
      name,
      provider,
      baseUrl,
      encryptedKey,
      modelId,
      temperature,
      maxTokens,
      timeoutMs,
      JSON.stringify(purposes),
      supportsJson,
      enabled,
      Number(id),
    );

    if (input?.isDefault) setDefaultModel(id);
    ensureDefault();
    return toPublicModel(getModelById(id));
  }

  if (rawKey && !secretReady()) throw new AiUnavailableError('请先配置 AI_SECRET 再保存 API Key');
  const encryptedKey = rawKey ? encryptSecret(rawKey) : '';
  const count = db.prepare('SELECT COUNT(*) AS count FROM ai_models').get().count;
  const isDefault = count === 0 || input?.isDefault ? 1 : 0;

  const result = db
    .prepare(
      `INSERT INTO ai_models
       (name, provider, baseUrl, apiKey, modelId, temperature, maxTokens, timeoutMs,
        purposes, supportsJson, enabled, isDefault)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      name,
      provider,
      baseUrl,
      encryptedKey,
      modelId,
      temperature,
      maxTokens,
      timeoutMs,
      JSON.stringify(purposes),
      supportsJson,
      enabled,
      isDefault,
    );

  if (isDefault) setDefaultModel(Number(result.lastInsertRowid));
  ensureDefault();
  return toPublicModel(getModelById(Number(result.lastInsertRowid)));
}

export function deleteModel(id) {
  const result = db.prepare('DELETE FROM ai_models WHERE id = ?').run(Number(id));
  if (!result.changes) throw new AiUnavailableError('模型不存在');
  ensureDefault();
}

function sanitizeError(error, model) {
  let message = String(error?.message || 'AI 调用失败').slice(0, 500);
  if (model?.apiKey) message = message.split(model.apiKey).join('****');
  return message;
}

export function logAi({ userId, purpose, modelId, status, latencyMs = 0, error = null }) {
  try {
    db.prepare(
      'INSERT INTO ai_logs (userId, purpose, modelId, status, latencyMs, error) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(userId || null, purpose, modelId || null, status, latencyMs, error);
  } catch {
    // logging must never break the request
  }
}

export async function testModel(id, userId) {
  const model = getModelById(id);
  if (!model) throw new AiUnavailableError('模型不存在');
  const started = Date.now();
  try {
    const reply = await callModel(
      model,
      [{ role: 'user', content: '只回复两个字：OK' }],
      { maxTokens: 16, temperature: 0, timeoutMs: 20000 },
    );
    const latencyMs = Date.now() - started;
    logAi({ userId, purpose: 'test', modelId: model.id, status: 'success', latencyMs });
    return { ok: true, reply: String(reply).slice(0, 100), latencyMs };
  } catch (error) {
    const message = sanitizeError(error, model);
    logAi({ userId, purpose: 'test', modelId: model.id, status: 'error', latencyMs: Date.now() - started, error: message });
    return { ok: false, error: message, latencyMs: Date.now() - started };
  }
}

export async function explainQuestion(question, { modelId, userId } = {}) {
  const model = resolveModel(modelId, 'explain');
  const cached = db
    .prepare('SELECT content FROM ai_explanations WHERE questionId = ? AND modelId = ?')
    .get(question.id, model.id);
  if (cached) return { content: cached.content, model: toPublicModel(model), cached: true };

  const started = Date.now();
  try {
    const content = await callModel(model, buildExplainMessages(question), {
      maxTokens: 900,
      temperature: 0.4,
    });
    db.prepare(
      `INSERT INTO ai_explanations (questionId, modelId, content)
       VALUES (?, ?, ?)
       ON CONFLICT(questionId, modelId) DO UPDATE SET
         content = excluded.content, createdAt = datetime('now')`,
    ).run(question.id, model.id, content);
    logAi({ userId, purpose: 'explain', modelId: model.id, status: 'success', latencyMs: Date.now() - started });
    return { content, model: toPublicModel(model), cached: false };
  } catch (error) {
    const message = sanitizeError(error, model);
    logAi({ userId, purpose: 'explain', modelId: model.id, status: 'error', latencyMs: Date.now() - started, error: message });
    throw new Error(message);
  }
}

export async function streamChat({ question, allowAnswer, userAnswer, history, modelId, userId, onDelta, signal }) {
  const model = resolveModel(modelId, 'chat');
  const messages = [
    ...buildChatMessages(question, { allowAnswer, userAnswer }),
    ...(Array.isArray(history) ? history : []),
  ];
  const started = Date.now();
  try {
    const text = await streamModel(model, messages, { maxTokens: 1000, temperature: 0.5, signal }, onDelta);
    logAi({ userId, purpose: 'chat', modelId: model.id, status: 'success', latencyMs: Date.now() - started });
    return { text, model: toPublicModel(model) };
  } catch (error) {
    const message = sanitizeError(error, model);
    logAi({ userId, purpose: 'chat', modelId: model.id, status: 'error', latencyMs: Date.now() - started, error: message });
    throw new Error(message);
  }
}

function salvageQuestions(text) {
  const marker = text.search(/"(?:questions|items|data)"\s*:/);
  const arrStart = text.indexOf('[', marker >= 0 ? marker : 0);
  if (arrStart < 0) return null;

  const items = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let i = arrStart + 1; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === '{') {
      if (depth === 0) start = i;
      depth += 1;
      continue;
    }
    if (char === '}') {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        try {
          items.push(JSON.parse(text.slice(start, i + 1)));
        } catch {
          // 残缺对象直接丢弃
        }
        start = -1;
      }
      if (depth < 0) break;
    }
    if (char === ']' && depth === 0) break;
  }

  return items.length ? items : null;
}

function extractJson(text) {
  let value = String(text || '').trim();
  value = value.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = value.indexOf('{');
  const end = value.lastIndexOf('}');
  if (start >= 0 && end > start) value = value.slice(start, end + 1);
  try {
    return JSON.parse(value);
  } catch (error) {
    // 输出被截断时，尽量保留已经完整的题目对象
    const salvaged = salvageQuestions(String(text || ''));
    if (salvaged) return { questions: salvaged, repaired: true };
    throw error;
  }
}

const EXTRACT_CHUNK_CHARS = 6000;
const EXTRACT_MAX_CHUNKS = 12;

function splitTextChunks(text, size = EXTRACT_CHUNK_CHARS, max = EXTRACT_MAX_CHUNKS) {
  const chunks = [];
  let rest = String(text || '');
  while (rest.length && chunks.length < max) {
    if (rest.length <= size) {
      chunks.push(rest);
      rest = '';
      break;
    }
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.6) cut = size;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return { chunks, truncated: rest.trim().length > 0 };
}

function validateAiQuestions(rawQuestions, { allowMissingAnswer = false } = {}) {
  const drafts = [];
  const failed = [];
  const seen = new Set();

  (Array.isArray(rawQuestions) ? rawQuestions : []).forEach((raw, index) => {
    const checked = validateQuestionInput(raw, allowMissingAnswer ? { requireAnswer: false } : undefined);
    if (!checked.ok) {
      failed.push({ index: index + 1, stem: String(raw?.stem || '').slice(0, 80), errors: checked.errors });
      return;
    }
    const key = checked.question.stem.replace(/\s+/g, '');
    if (seen.has(key)) {
      failed.push({ index: index + 1, stem: checked.question.stem.slice(0, 80), errors: ['题干重复'] });
      return;
    }
    seen.add(key);
    drafts.push({ ...checked.question, source: 'ai' });
  });

  return { drafts, failed };
}

export async function generateQuestions(text, count, { modelId, userId } = {}) {
  const model = resolveModel(modelId, 'generate');
  const safeCount = Math.min(20, Math.max(1, Number(count) || 5));
  const started = Date.now();
  try {
    const content = await callModel(model, buildGenerateMessages(text, safeCount), {
      jsonMode: true,
      maxTokens: 3000,
      temperature: 0.5,
    });
    const parsed = extractJson(content);
    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : Array.isArray(parsed) ? parsed : [];
    const { drafts, failed } = validateAiQuestions(rawQuestions);

    logAi({ userId, purpose: 'generate', modelId: model.id, status: 'success', latencyMs: Date.now() - started });
    return { drafts, failed, model: toPublicModel(model) };
  } catch (error) {
    const message = sanitizeError(error, model);
    logAi({ userId, purpose: 'generate', modelId: model.id, status: 'error', latencyMs: Date.now() - started, error: message });
    throw new Error(message);
  }
}

export async function extractQuestionsWithAI(text, { modelId, userId } = {}) {
  const model = resolveModel(modelId, 'generate');
  const started = Date.now();
  const { chunks, truncated } = splitTextChunks(text);
  const drafts = [];
  const failed = [];
  const warnings = [];
  const seen = new Set();
  let failedChunks = 0;
  let lastError = null;

  try {
    for (const chunk of chunks) {
      let content;
      try {
        content = await callModel(model, buildExtractMessages(chunk), {
          jsonMode: true,
          maxTokens: 4000,
          temperature: 0.2,
        });
      } catch (error) {
        failedChunks += 1;
        lastError = error;
        continue;
      }

      let parsed;
      try {
        parsed = extractJson(content);
      } catch (error) {
        failedChunks += 1;
        lastError = error;
        continue;
      }
      if (parsed?.repaired) warnings.push('部分 AI 输出被截断，已保留能识别的题目。');

      const rawQuestions = Array.isArray(parsed?.questions)
        ? parsed.questions
        : Array.isArray(parsed)
          ? parsed
          : [];
      const checked = validateAiQuestions(rawQuestions, { allowMissingAnswer: true });
      for (const draft of checked.drafts) {
        const key = draft.stem.replace(/\s+/g, '');
        if (seen.has(key)) continue;
        seen.add(key);
        drafts.push(draft);
      }
      failed.push(...checked.failed);
    }

    if (!drafts.length && !failed.length && failedChunks === chunks.length) {
      throw lastError || new Error('AI 没有返回可用结果');
    }
    if (failedChunks) warnings.push(`${failedChunks}/${chunks.length} 段解析失败，已跳过。`);
    if (truncated) {
      warnings.push(`文档较长，本次只解析了前 ${chunks.length} 段（约 ${EXTRACT_CHUNK_CHARS * chunks.length} 字）。`);
    }
    const uniqueWarnings = [...new Set(warnings)];

    logAi({ userId, purpose: 'extract', modelId: model.id, status: 'success', latencyMs: Date.now() - started });
    return { drafts, failed, warnings: uniqueWarnings, model: toPublicModel(model) };
  } catch (error) {
    const message = sanitizeError(error, model);
    logAi({ userId, purpose: 'extract', modelId: model.id, status: 'error', latencyMs: Date.now() - started, error: message });
    throw new Error(message);
  }
}

export async function enrichQuestionDrafts(drafts, { modelId, userId } = {}) {
  if (!Array.isArray(drafts) || !drafts.length) return { drafts, error: null };
  const model = resolveModel(modelId, 'generate');
  const started = Date.now();
  let lastError = null;
  const chunkSize = 8;

  for (let start = 0; start < drafts.length; start += chunkSize) {
    const batch = drafts.slice(start, start + chunkSize);
    try {
      const content = await callModel(model, buildEnrichMessages(batch), {
        jsonMode: true,
        maxTokens: 3000,
        temperature: 0.2,
      });
      const parsed = extractJson(content);
      const list = Array.isArray(parsed.questions) ? parsed.questions : [];
      for (const item of list) {
        const index = Number(item?.index) - 1;
        if (!Number.isInteger(index) || index < 0 || index >= batch.length) continue;
        const target = batch[index];
        const missingAnswer = !(target.answer || []).length;
        if (missingAnswer && ['single', 'multiple', 'judge', 'fill', 'short'].includes(item.type)) {
          target.type = item.type;
        }
        const answer = (Array.isArray(item.answer) ? item.answer : [item.answer])
          .map((value) => String(value ?? '').trim())
          .filter(Boolean);
        if (missingAnswer && answer.length) target.answer = answer;
        if (!target.analysis && item.analysis) target.analysis = String(item.analysis).trim().slice(0, 5000);
      }
    } catch (error) {
      lastError = sanitizeError(error, model);
    }
  }

  const status = lastError ? 'error' : 'success';
  logAi({ userId, purpose: 'generate', modelId: model.id, status, latencyMs: Date.now() - started, error: lastError });
  return { drafts, error: lastError ? `AI 补全答案/解析失败：${lastError}` : null };
}

export async function gradeShortAnswers(items, { modelId, userId } = {}) {
  if (!Array.isArray(items) || !items.length) return new Map();
  const model = resolveModel(modelId, 'chat');
  const started = Date.now();
  try {
    const content = await callModel(model, buildGradeShortMessages(items), {
      jsonMode: true,
      maxTokens: 3000,
      temperature: 0,
    });
    const parsed = extractJson(content);
    const list = Array.isArray(parsed.results) ? parsed.results : [];
    const verdicts = new Map();
    for (const item of list) {
      const index = Number(item?.index) - 1;
      if (Number.isInteger(index) && index >= 0 && index < items.length) {
        const value = item.correct;
        verdicts.set(index, value === true || value === 1 || value === 'true' || value === '正确' || value === '对');
      }
    }
    logAi({ userId, purpose: 'grade', modelId: model.id, status: 'success', latencyMs: Date.now() - started });
    return verdicts;
  } catch (error) {
    const message = sanitizeError(error, model);
    logAi({ userId, purpose: 'grade', modelId: model.id, status: 'error', latencyMs: Date.now() - started, error: message });
    throw new Error(message);
  }
}

export function aiStatus() {
  const models = listModels();
  const defaultModel = models.find((model) => model.isDefault && model.enabled) || models.find((model) => model.enabled) || null;
  return {
    configured: models.some((model) => model.enabled),
    secretReady: secretReady(),
    modelCount: models.length,
    defaultModel: defaultModel
      ? { id: defaultModel.id, name: defaultModel.name, provider: defaultModel.provider, modelId: defaultModel.modelId }
      : null,
  };
}
