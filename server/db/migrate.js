import { db } from './sqlite.js';

const QUESTIONS_TABLE = `
CREATE TABLE questions_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ownerId INTEGER REFERENCES users(id) ON DELETE SET NULL,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  type TEXT NOT NULL CHECK (type IN ('single', 'multiple', 'judge', 'fill', 'short')),
  stem TEXT NOT NULL,
  options TEXT NOT NULL CHECK (json_valid(options)),
  answer TEXT NOT NULL CHECK (json_valid(answer)),
  analysis TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '未分类',
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'hidden', 'disabled')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'import', 'ai', 'promoted')),
  aiGenerated INTEGER NOT NULL DEFAULT 0 CHECK (aiGenerated IN (0, 1)),
  qualityStatus TEXT NOT NULL DEFAULT 'approved' CHECK (qualityStatus IN ('pending', 'approved', 'rejected')),
  contributedBy INTEGER REFERENCES users(id) ON DELETE SET NULL,
  createdBy INTEGER REFERENCES users(id) ON DELETE SET NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
)`;

const COLUMNS = `id, ownerId, visibility, type, stem, options, answer, analysis, category, difficulty,
  status, source, aiGenerated, qualityStatus, contributedBy, createdBy, createdAt, updatedAt`;

export function migrateLearningFeatures() {
  const columns = db.prepare("PRAGMA table_info('sessions')").all();
  if (columns.some((column) => column.name === 'taskId')) return false;
  db.prepare('ALTER TABLE sessions ADD COLUMN taskId INTEGER REFERENCES study_tasks(id) ON DELETE SET NULL').run();
  return true;
}

export function migrateProfile() {
  const columns = db.prepare("PRAGMA table_info('users')").all();
  let changed = false;
  if (!columns.some((column) => column.name === 'nickname')) {
    db.prepare("ALTER TABLE users ADD COLUMN nickname TEXT NOT NULL DEFAULT ''").run();
    changed = true;
  }
  if (!columns.some((column) => column.name === 'email')) {
    db.prepare("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''").run();
    changed = true;
  }
  return changed;
}

export function migrateCategories() {
  db.exec(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    note TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  db.prepare("INSERT OR IGNORE INTO categories (name, sort) VALUES ('未分类', 0)").run();
  const existing = new Set(db.prepare('SELECT name FROM categories').all().map((row) => row.name));
  const rows = db
    .prepare("SELECT DISTINCT category FROM questions WHERE visibility = 'public' AND category IS NOT NULL AND category != ''")
    .all();
  let added = 0;
  for (const row of rows) {
    if (!existing.has(row.category)) {
      db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)').run(row.category);
      existing.add(row.category);
      added += 1;
    }
  }
  return added > 0;
}

export function migrateFavoriteMode() {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'sessions'").get();
  if (!row || row.sql.includes("'favorite'")) return false;

  db.pragma('foreign_keys = OFF');
  try {
    db.exec('BEGIN');
    db.exec('DROP TABLE IF EXISTS sessions_new');
    db.exec(`CREATE TABLE sessions_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mode TEXT NOT NULL CHECK (mode IN ('category', 'random', 'wrong', 'mine', 'favorite')),
      category TEXT,
      questionIds TEXT NOT NULL CHECK (json_valid(questionIds)),
      total INTEGER NOT NULL,
      correctCount INTEGER NOT NULL DEFAULT 0,
      correctRate REAL NOT NULL DEFAULT 0,
      durationSec INTEGER NOT NULL DEFAULT 0,
      startedAt TEXT NOT NULL DEFAULT (datetime('now')),
      submittedAt TEXT,
      taskId INTEGER REFERENCES study_tasks(id) ON DELETE SET NULL
    )`);
    db.exec(`INSERT INTO sessions_new
      (id, userId, mode, category, questionIds, total, correctCount, correctRate, durationSec, startedAt, submittedAt, taskId)
      SELECT id, userId, mode, category, questionIds, total, correctCount, correctRate, durationSec, startedAt, submittedAt, taskId FROM sessions`);
    db.exec('DROP TABLE sessions');
    db.exec('ALTER TABLE sessions_new RENAME TO sessions');
    db.exec('CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(userId, startedAt)');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.pragma('foreign_keys = ON');
  }
  return true;
}

export function migrateAnswerReview() {  const columns = db.prepare("PRAGMA table_info('answers')").all();
  if (columns.some((column) => column.name === 'needsReview')) return false;
  db.prepare('ALTER TABLE answers ADD COLUMN needsReview INTEGER NOT NULL DEFAULT 0 CHECK (needsReview IN (0, 1))').run();
  return true;
}

export function migrateQuestionTypes() {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'questions'")
    .get();
  if (!row || (row.sql.includes("'fill'") && row.sql.includes("'short'"))) return false;

  db.pragma('foreign_keys = OFF');
  try {
    db.exec('BEGIN');
    db.exec('DROP TABLE IF EXISTS questions_new');
    db.exec(QUESTIONS_TABLE);
    db.exec(`INSERT INTO questions_new (${COLUMNS}) SELECT ${COLUMNS} FROM questions`);
    db.exec('DROP TABLE questions');
    db.exec('ALTER TABLE questions_new RENAME TO questions');
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.pragma('foreign_keys = ON');
  }
  return true;
}
