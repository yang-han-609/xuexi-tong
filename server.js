import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { ASSETS_DIR, PORT, PUBLIC_DIR, SERVER_DIR } from './server/config.js';
import { db } from './server/db/sqlite.js';
import { seedDatabase } from './server/db/seed.js';
import {
  migrateAnswerReview,
  migrateCategories,
  migrateFavoriteMode,
  migrateLearningFeatures,
  migrateProfile,
  migrateQuestionTypes,
} from './server/db/migrate.js';
import authRouter from './server/routes/auth.js';
import questionsRouter from './server/routes/questions.js';
import practiceRouter from './server/routes/practice.js';
import wrongbookRouter from './server/routes/wrongbook.js';
import favoritesRouter from './server/routes/favorites.js';
import statsRouter from './server/routes/stats.js';
import myRouter from './server/routes/my.js';
import adminRouter from './server/routes/admin.js';
import adminCategoriesRouter from './server/routes/categories.js';
import { adminImportRouter, myImportRouter } from './server/routes/imports.js';
import { adminAiRouter, studentAiRouter } from './server/routes/ai.js';
import adminInsightsRouter from './server/routes/insights.js';

const schema = fs.readFileSync(path.join(SERVER_DIR, 'db', 'schema.sql'), 'utf8');
db.exec(schema);
if (migrateQuestionTypes()) {
  db.exec(schema);
  console.log('已升级题库表结构：新增填空、简答题类型');
}
if (migrateAnswerReview()) console.log('已升级答题记录：支持简答题手动自评');
if (migrateLearningFeatures()) console.log('已升级练习记录：支持个性化推荐任务');
if (migrateFavoriteMode()) console.log('已升级练习记录：支持收藏练习');
if (migrateProfile()) console.log('已升级用户表：支持昵称与邮箱');
if (migrateCategories()) console.log('已同步题库分类：公共题分类已登记');
const seed = seedDatabase();
if (seed.adminCreated) console.log('已创建管理员账号：admin / admin123');
if (seed.inserted) console.log(`已写入 ${seed.inserted} 道种子题`);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/network', (req, res) => {
  res.json({ port: PORT, lan: lanAddresses().map((ip) => `http://${ip}:${PORT}`) });
});

app.use('/api/auth', authRouter);
app.use('/api/questions', questionsRouter);
app.use('/api/practice', practiceRouter);
app.use('/api/wrongbook', wrongbookRouter);
app.use('/api/favorites', favoritesRouter);
app.use('/api/stats', statsRouter);
app.use('/api/my/import', myImportRouter);
app.use('/api/my', myRouter);
app.use('/api/admin/import', adminImportRouter);
app.use('/api/admin/ai', adminAiRouter);
app.use('/api/admin/insights', adminInsightsRouter);
app.use('/api/admin/categories', adminCategoriesRouter);
app.use('/api/admin', adminRouter);
app.use('/api/ai', studentAiRouter);

app.use('/api', (req, res) => {
  res.status(404).json({ error: '接口不存在' });
});

app.use('/assets', express.static(ASSETS_DIR, { maxAge: '7d' }));
app.use(express.static(PUBLIC_DIR, { index: 'index.html', maxAge: 0 }));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? '文件不能超过 10MB' : `上传失败：${err.message}`;
    return res.status(400).json({ error: message });
  }
  if (err?.status) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: '服务器内部错误' });
});

function networkEntries() {
  const result = [];
  for (const [name, items] of Object.entries(os.networkInterfaces())) {
    for (const item of items || []) {
      if (item.family !== 'IPv4' || item.internal) continue;
      if (item.address.startsWith('169.254.')) continue;
      result.push({ name, address: item.address });
    }
  }
  return result;
}

const VIRTUAL_ADAPTER = /(vmware|vmnet|virtualbox|vbox|vethernet|wsl|loopback|bluetooth|蓝牙|本地连接|vgate|tap|tun|vpn)/i;

function adapterRank(name) {
  if (/(wlan|wi-?fi|无线)/i.test(name)) return 0;
  if (/(ethernet|以太网|eth\d)/i.test(name)) return 1;
  return 2;
}

function lanAddresses() {
  const entries = networkEntries();
  const physical = entries.filter((item) => !VIRTUAL_ADAPTER.test(item.name));
  return (physical.length ? physical : entries)
    .sort((a, b) => adapterRank(a.name) - adapterRank(b.name))
    .map((item) => item.address);
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n学习TONG · 在线刷题与错题本已启动`);
  console.log(`本机：http://localhost:${PORT}`);
  for (const address of lanAddresses()) console.log(`局域网：http://${address}:${PORT}`);
  console.log('');
});
