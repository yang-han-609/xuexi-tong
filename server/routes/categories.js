import { Router } from 'express';
import { db, transaction } from '../db/sqlite.js';
import { requireAdmin, requireAuth } from '../auth.js';

const router = Router();
router.use(requireAuth, requireAdmin);

function listWithCounts() {
  return db
    .prepare(
      `SELECT c.id, c.name, c.note, c.sort, c.createdAt,
         (SELECT COUNT(*) FROM questions q WHERE q.category = c.name) AS total,
         (SELECT COUNT(*) FROM questions q WHERE q.category = c.name AND q.visibility = 'public') AS publicCount,
         (SELECT COUNT(*) FROM questions q WHERE q.category = c.name AND q.visibility = 'public' AND q.status = 'published') AS publishedCount
       FROM categories c
       ORDER BY c.sort ASC, c.id ASC`,
    )
    .all();
}

function moveCategoryRefs(fromName, toName) {
  if (fromName === toName) return;
  db.prepare('UPDATE questions SET category = ? WHERE category = ?').run(toName, fromName);
  db.prepare('UPDATE sessions SET category = ? WHERE category = ?').run(toName, fromName);
  db.prepare('UPDATE study_tasks SET category = ? WHERE category = ?').run(toName, fromName);
}

router.get('/', (req, res) => {
  res.json({ items: listWithCounts() });
});

router.post('/', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 40);
  const note = String(req.body?.note || '').trim().slice(0, 200);
  if (!name) return res.status(400).json({ error: '分类名称不能为空' });
  try {
    const result = db.prepare('INSERT INTO categories (name, note) VALUES (?, ?)').run(name, note);
    res
      .status(201)
      .json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(result.lastInsertRowid)) });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: '该分类已存在' });
    throw error;
  }
});

router.patch('/:id', (req, res) => {
  const id = Number(req.params.id);
  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!category) return res.status(404).json({ error: '分类不存在' });
  const name = String(req.body?.name ?? category.name).trim().slice(0, 40);
  const note = String(req.body?.note ?? category.note).trim().slice(0, 200);
  if (!name) return res.status(400).json({ error: '分类名称不能为空' });
  if (name === category.name && note === category.note) {
    return res.json({ category });
  }
  if (category.name === '未分类' && name !== '未分类') {
    return res.status(400).json({ error: '「未分类」不能重命名' });
  }
  try {
    transaction(() => {
      if (name !== category.name) moveCategoryRefs(category.name, name);
      db.prepare('UPDATE categories SET name = ?, note = ? WHERE id = ?').run(name, note, id);
    });
    res.json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(id) });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) return res.status(409).json({ error: '该分类已存在' });
    throw error;
  }
});

router.post('/merge', (req, res) => {
  const sourceId = Number(req.body?.sourceId);
  const targetId = Number(req.body?.targetId);
  if (!sourceId || !targetId || sourceId === targetId) {
    return res.status(400).json({ error: '请选择两个不同的分类' });
  }
  const source = db.prepare('SELECT * FROM categories WHERE id = ?').get(sourceId);
  const target = db.prepare('SELECT * FROM categories WHERE id = ?').get(targetId);
  if (!source || !target) return res.status(404).json({ error: '分类不存在' });
  if (source.name === '未分类') return res.status(400).json({ error: '「未分类」不能被合并' });

  transaction(() => {
    moveCategoryRefs(source.name, target.name);
    db.prepare('DELETE FROM categories WHERE id = ?').run(sourceId);
  });
  res.json({ ok: true, target: target.name });
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!category) return res.status(404).json({ error: '分类不存在' });
  if (category.name === '未分类') return res.status(400).json({ error: '「未分类」不能删除' });
  transaction(() => {
    moveCategoryRefs(category.name, '未分类');
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  });
  res.json({ ok: true });
});

export default router;
