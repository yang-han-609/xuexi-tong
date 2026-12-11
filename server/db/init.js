import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './sqlite.js';
import { seedDatabase } from './seed.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const schema = fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8');

db.exec(schema);
const result = seedDatabase();

console.log(`SQLite 初始化完成：新增 ${result.inserted} 道种子题，共 ${result.totalSeed} 道。`);
if (result.adminCreated) console.log('管理员账号：admin / admin123');
if (result.invalid.length) {
  console.warn(`有 ${result.invalid.length} 道种子题校验失败：`);
  for (const item of result.invalid) console.warn(`- ${item.stem}: ${item.errors.join('；')}`);
}

db.close();
