import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { db, transaction } from '../db/sqlite.js';
import { requireAdmin, requireAuth, requireStudent } from '../auth.js';
import { isSupportedFile } from '../import/extract.js';
import { parseDocument } from '../import/parse.js';
import { validateQuestionInput } from '../validate.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!isSupportedFile(file.originalname)) {
      callback(new Error('仅支持 .docx、文字版 .pdf、.txt、.md、.json'));
      return;
    }
    callback(null, true);
  },
});

function decodeFilename(name) {
  const value = String(name || '');
  const decoded = Buffer.from(value, 'latin1').toString('utf8');
  return decoded.includes('\ufffd') ? value : decoded;
}

function parseResult(row) {
  if (!row?.resultJson) return null;
  try {
    return JSON.parse(row.resultJson);
  } catch {
    return null;
  }
}

function jobToJson(row, includeResult = false) {
  if (!row) return null;
  return {
    id: row.id,
    scope: row.scope,
    filename: row.filename,
    fileType: row.fileType,
    parseMode: row.parseMode,
    status: row.status,
    total: row.total,
    success: row.success,
    failed: row.failed,
    error: row.error,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(includeResult ? { result: parseResult(row) } : {}),
  };
}

function checkQuota(userId, scope) {
  const limit = scope === 'public' ? 20 : 5;
  const used = db
    .prepare("SELECT COUNT(*) AS count FROM import_jobs WHERE userId = ? AND date(createdAt) = date('now')")
    .get(userId).count;
  if (used >= limit) {
    const error = new Error(scope === 'public' ? '今日导入额度已用完（管理员 20 份）' : '今日导入额度已用完（学生 5 份）');
    error.status = 429;
    throw error;
  }
}

async function handleUpload(req, res, scope) {
  if (!req.file) return res.status(400).json({ error: '请选择要导入的文件' });
  try {
    checkQuota(req.user.id, scope);
  } catch (error) {
    return res.status(error.status || 400).json({ error: error.message });
  }

  const parseMode = req.body?.parseMode === 'ai' ? 'ai' : 'rule';
  const originalName = decodeFilename(req.file.originalname);
  const ext = path.extname(originalName).toLowerCase();
  const jobResult = db
    .prepare(
      `INSERT INTO import_jobs (userId, scope, filename, fileType, parseMode, status)
       VALUES (?, ?, ?, ?, ?, 'parsing')`,
    )
    .run(req.user.id, scope, originalName.slice(0, 200), ext, parseMode);
  const jobId = Number(jobResult.lastInsertRowid);

  try {
    const result = await parseDocument({
      buffer: req.file.buffer,
      filename: originalName,
      parseMode,
      userId: req.user.id,
    });
    db.prepare(
      `UPDATE import_jobs SET status = 'ready', total = ?, success = ?, failed = ?,
         resultJson = ?, updatedAt = datetime('now') WHERE id = ?`,
    ).run(
      result.drafts.length + result.failed.length,
      result.drafts.length,
      result.failed.length,
      JSON.stringify(result),
      jobId,
    );
    const job = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(jobId);
    res.status(201).json({ job: jobToJson(job), ...result });
  } catch (error) {
    db.prepare(
      "UPDATE import_jobs SET status = 'failed', error = ?, updatedAt = datetime('now') WHERE id = ?",
    ).run(String(error.message || '解析失败').slice(0, 500), jobId);
    res.status(400).json({ error: error.message || '解析失败', jobId });
  }
}

function readJob(req, res, scope) {
  const job = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(Number(req.params.jobId));
  if (!job) {
    res.status(404).json({ error: '导入任务不存在' });
    return null;
  }
  if (scope === 'private' && job.userId !== req.user.id) {
    res.status(403).json({ error: '无权查看该导入任务' });
    return null;
  }
  if (scope === 'public' && job.scope !== 'public') {
    res.status(403).json({ error: '该任务不是公共题库导入' });
    return null;
  }
  return job;
}

function confirmImport(req, res, scope) {
  const job = readJob(req, res, scope);
  if (!job) return;
  if (job.status !== 'ready') return res.status(400).json({ error: '该任务当前不可导入' });

  const stored = parseResult(job);
  const drafts = stored?.drafts || [];
  const editedDrafts = Array.isArray(req.body?.questions) ? req.body.questions : null;
  const categoryOverride = String(req.body?.category || '').trim().slice(0, 40);
  const indexes = Array.isArray(req.body?.indexes)
    ? req.body.indexes.map(Number).filter((index) => Number.isInteger(index))
    : drafts.map((_, index) => index);
  if (!indexes.length) return res.status(400).json({ error: '请至少选择一道题' });

  const insert = db.prepare(
    `INSERT INTO questions
     (ownerId, visibility, type, stem, options, answer, analysis, category, difficulty,
      status, source, aiGenerated, qualityStatus, createdBy)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'import', ?, ?, ?)`,
  );

  const imported = [];
  const skipped = [];

  transaction(() => {
    for (const index of indexes) {
      const raw = editedDrafts?.[index] || drafts[index];
      if (!raw) continue;
      const checked = validateQuestionInput(categoryOverride ? { ...raw, category: categoryOverride } : raw);
      if (!checked.ok) {
        skipped.push({ index, stem: raw.stem?.slice(0, 80), reason: checked.errors.join('；') });
        continue;
      }
      const q = checked.question;

      const duplicate = db
        .prepare(
          scope === 'public'
            ? "SELECT id FROM questions WHERE visibility = 'public' AND stem = ?"
            : 'SELECT id FROM questions WHERE ownerId = ? AND stem = ?',
        )
        .get(...(scope === 'public' ? [q.stem] : [req.user.id, q.stem]));

      if (duplicate) {
        skipped.push({ index, stem: q.stem.slice(0, 80), reason: '题库中已存在相同题干' });
        continue;
      }

      const ownerId = scope === 'public' ? null : req.user.id;
      const visibility = scope === 'public' ? 'public' : 'private';
      const status = scope === 'public' ? 'hidden' : 'published';
      const aiGenerated = raw.source === 'ai' || raw.aiGenerated ? 1 : 0;
      const qualityStatus = aiGenerated ? 'pending' : 'approved';

      const result = insert.run(
        ownerId,
        visibility,
        q.type,
        q.stem,
        JSON.stringify(q.options),
        JSON.stringify(q.answer),
        q.analysis,
        q.category,
        q.difficulty,
        status,
        aiGenerated,
        qualityStatus,
        req.user.id,
      );
      imported.push(Number(result.lastInsertRowid));
    }

    db.prepare(
      "UPDATE import_jobs SET status = 'imported', success = ?, failed = ?, updatedAt = datetime('now') WHERE id = ?",
    ).run(imported.length, skipped.length, job.id);
  });

  res.json({
    imported: imported.length,
    skipped,
    job: jobToJson(db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(job.id)),
  });
}

export const myImportRouter = Router();
myImportRouter.use(requireAuth, requireStudent);
myImportRouter.post('/', upload.single('file'), (req, res) => handleUpload(req, res, 'private'));
myImportRouter.get('/jobs', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM import_jobs WHERE userId = ? ORDER BY id DESC LIMIT 20')
    .all(req.user.id);
  res.json({ items: rows.map((row) => jobToJson(row)) });
});
myImportRouter.get('/:jobId', (req, res) => {
  const job = readJob(req, res, 'private');
  if (job) res.json({ job: jobToJson(job, true) });
});
myImportRouter.post('/:jobId/confirm', (req, res) => confirmImport(req, res, 'private'));

export const adminImportRouter = Router();
adminImportRouter.use(requireAuth, requireAdmin);
adminImportRouter.post('/', upload.single('file'), (req, res) => handleUpload(req, res, 'public'));
adminImportRouter.get('/jobs', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM import_jobs WHERE scope = ? ORDER BY id DESC LIMIT 50')
    .all('public');
  res.json({ items: rows.map((row) => jobToJson(row)) });
});
adminImportRouter.get('/:jobId', (req, res) => {
  const job = readJob(req, res, 'public');
  if (job) res.json({ job: jobToJson(job, true) });
});
adminImportRouter.post('/:jobId/confirm', (req, res) => confirmImport(req, res, 'public'));
