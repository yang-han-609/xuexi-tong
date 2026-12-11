CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  nickname TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  note TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auth_tokens (
  token TEXT PRIMARY KEY,
  userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expiresAt INTEGER NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(userId);

CREATE TABLE IF NOT EXISTS questions (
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
);

CREATE INDEX IF NOT EXISTS idx_questions_visibility_status ON questions(visibility, status);
CREATE INDEX IF NOT EXISTS idx_questions_owner_status ON questions(ownerId, status);
CREATE INDEX IF NOT EXISTS idx_questions_category ON questions(category);
CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_public_stem ON questions(stem) WHERE visibility = 'public';

CREATE TABLE IF NOT EXISTS study_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  count INTEGER NOT NULL CHECK (count BETWEEN 1 AND 50),
  note TEXT NOT NULL DEFAULT '',
  createdBy INTEGER REFERENCES users(id) ON DELETE SET NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_study_tasks_user ON study_tasks(userId, createdAt);

CREATE TABLE IF NOT EXISTS sessions (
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
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(userId, startedAt);

CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sessionId INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  questionId INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  userAnswer TEXT NOT NULL CHECK (json_valid(userAnswer)),
  isCorrect INTEGER NOT NULL CHECK (isCorrect IN (0, 1)),
  needsReview INTEGER NOT NULL DEFAULT 0 CHECK (needsReview IN (0, 1)),
  answeredAt TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (sessionId, questionId)
);

CREATE INDEX IF NOT EXISTS idx_answers_user_time ON answers(userId, answeredAt);
CREATE INDEX IF NOT EXISTS idx_answers_question ON answers(questionId);

CREATE TABLE IF NOT EXISTS wrongbook (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  questionId INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  wrongCount INTEGER NOT NULL DEFAULT 1,
  mastered INTEGER NOT NULL DEFAULT 0 CHECK (mastered IN (0, 1)),
  lastWrongAt TEXT NOT NULL DEFAULT (datetime('now')),
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (userId, questionId)
);

CREATE INDEX IF NOT EXISTS idx_wrongbook_user ON wrongbook(userId, mastered);

CREATE TABLE IF NOT EXISTS favorites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  questionId INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (userId, questionId)
);

CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(userId);

CREATE TABLE IF NOT EXISTS import_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('private', 'public')),
  filename TEXT NOT NULL,
  fileType TEXT NOT NULL,
  parseMode TEXT NOT NULL CHECK (parseMode IN ('ai', 'rule')),
  status TEXT NOT NULL CHECK (status IN ('queued', 'extracting', 'parsing', 'ready', 'imported', 'failed')),
  total INTEGER NOT NULL DEFAULT 0,
  success INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  resultJson TEXT,
  error TEXT,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_import_jobs_user ON import_jobs(userId, createdAt);

CREATE TABLE IF NOT EXISTS ai_models (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'anthropic', 'gemini')),
  baseUrl TEXT NOT NULL,
  apiKey TEXT NOT NULL DEFAULT '',
  modelId TEXT NOT NULL,
  temperature REAL NOT NULL DEFAULT 0.7,
  maxTokens INTEGER NOT NULL DEFAULT 1200,
  timeoutMs INTEGER NOT NULL DEFAULT 60000,
  purposes TEXT NOT NULL DEFAULT '["explain","chat"]' CHECK (json_valid(purposes)),
  supportsJson INTEGER NOT NULL DEFAULT 0 CHECK (supportsJson IN (0, 1)),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  isDefault INTEGER NOT NULL DEFAULT 0 CHECK (isDefault IN (0, 1)),
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_explanations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  questionId INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  modelId INTEGER NOT NULL REFERENCES ai_models(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (questionId, modelId)
);

CREATE TABLE IF NOT EXISTS ai_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period TEXT NOT NULL DEFAULT 'all',
  content TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (userId, period)
);

CREATE TABLE IF NOT EXISTS ai_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER REFERENCES users(id) ON DELETE SET NULL,
  purpose TEXT NOT NULL,
  modelId INTEGER REFERENCES ai_models(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  latencyMs INTEGER NOT NULL DEFAULT 0,
  promptTokens INTEGER NOT NULL DEFAULT 0,
  completionTokens INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_ai_logs_user_time ON ai_logs(userId, createdAt);
