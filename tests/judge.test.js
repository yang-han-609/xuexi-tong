import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeAnswer, normalizeAnswerForType, isCorrect, hydrateQuestion, gradeQuestions, toPublicQuestion } from '../server/judge.js';

test('normalizeAnswer dedupes, uppercases, trims and sorts', () => {
  assert.deepEqual(normalizeAnswer([' b ', 'a', 'A', '']), ['A', 'B']);
  assert.deepEqual(normalizeAnswer('A'), []);
  assert.deepEqual(normalizeAnswer(undefined), []);
});

test('single choice is correct only on exact match', () => {
  const question = { answer: ['A'] };
  assert.equal(isCorrect(question, ['A']), true);
  assert.equal(isCorrect(question, ['a']), true);
  assert.equal(isCorrect(question, ['B']), false);
  assert.equal(isCorrect(question, ['A', 'B']), false);
});

test('multiple choice requires the full set (all-or-nothing)', () => {
  const question = { answer: ['A', 'C'] };
  assert.equal(isCorrect(question, ['C', 'A']), true);
  assert.equal(isCorrect(question, ['A']), false);
  assert.equal(isCorrect(question, ['A', 'B', 'C']), false);
});

test('unanswered questions are graded wrong', () => {
  assert.equal(isCorrect({ answer: ['A'] }, []), false);
});

test('hydrateQuestion parses JSON columns from sqlite rows', () => {
  const row = { id: 1, options: '[{"key":"A","text":"甲"}]', answer: '["A"]', aiGenerated: 1 };
  const question = hydrateQuestion(row);
  assert.deepEqual(question.options, [{ key: 'A', text: '甲' }]);
  assert.deepEqual(question.answer, ['A']);
  assert.equal(question.aiGenerated, true);
});

test('gradeQuestions handles raw sqlite rows whose answer is still a JSON string', () => {
  const rows = [
    { id: 1, options: '["甲","乙"]', answer: '["A"]' },
    { id: 2, options: '["甲","乙"]', answer: '["B"]' },
  ];
  const graded = gradeQuestions(rows, { 1: ['A'], 2: ['A'] });
  assert.equal(graded[0].isCorrect, true);
  assert.equal(graded[1].isCorrect, false);
});

test('toPublicQuestion never leaks answer or analysis', () => {
  const row = { id: 1, type: 'single', stem: '题干', options: '["甲","乙"]', answer: '["A"]', analysis: '解析' };
  const pub = toPublicQuestion(row);
  assert.equal('answer' in pub, false);
  assert.equal('analysis' in pub, false);
  assert.equal(pub.stem, '题干');
});

test('fill answers accept any configured alternative', () => {
  const question = { type: 'fill', answer: ['80', '80端口'] };
  assert.equal(isCorrect(question, ['80']), true);
  assert.equal(isCorrect(question, ['80端口']), true);
  assert.equal(isCorrect(question, ['8080']), false);
  assert.equal(isCorrect(question, []), false);
});

test('short answers preserve text and require AI or manual review', () => {
  const question = { type: 'short', answer: ['HTTPS uses TLS encryption.'] };
  assert.deepEqual(normalizeAnswerForType(['HTTPS uses TLS'], 'short'), ['HTTPS uses TLS']);
  assert.equal(isCorrect(question, ['HTTPS uses TLS encryption.']), false);
  assert.equal(isCorrect(question, []), false);
});
