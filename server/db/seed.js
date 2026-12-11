import { db } from './sqlite.js';
import { hashPassword } from '../auth.js';
import { validateQuestionInput } from '../validate.js';
import { seedQuestions } from './seed-data.js';

export function seedDatabase() {
  let admin = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  let adminCreated = false;

  if (!admin) {
    const result = db
      .prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)')
      .run('admin', hashPassword('admin123'), 'admin');
    admin = { id: Number(result.lastInsertRowid) };
    adminCreated = true;
  }

  const insert = db.prepare(`
    INSERT OR IGNORE INTO questions
      (ownerId, visibility, type, stem, options, answer, analysis, category, difficulty,
       status, source, aiGenerated, qualityStatus, contributedBy, createdBy)
    VALUES (?, 'public', ?, ?, ?, ?, ?, ?, ?, 'published', 'manual', 0, 'approved', NULL, ?)
  `);

  let inserted = 0;
  const invalid = [];
  for (const row of seedQuestions) {
    const checked = validateQuestionInput(row);
    if (!checked.ok) {
      invalid.push({ stem: row.stem, errors: checked.errors });
      continue;
    }
    const question = checked.question;
    const result = insert.run(
      null,
      question.type,
      question.stem,
      JSON.stringify(question.options),
      JSON.stringify(question.answer),
      question.analysis,
      question.category,
      question.difficulty,
      admin.id,
    );
    inserted += result.changes;
  }

  return {
    adminCreated,
    inserted,
    totalSeed: seedQuestions.length,
    invalid,
  };
}
