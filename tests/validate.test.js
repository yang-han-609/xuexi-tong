import test from 'node:test';
import assert from 'node:assert/strict';

import { validateQuestionInput } from '../server/validate.js';

test('accepts a well-formed single choice question', () => {
  const result = validateQuestionInput({
    type: 'single',
    stem: 'HTTP 默认端口是多少？',
    options: ['80', '443', '22', '21'],
    answer: 'A',
    category: '网络',
  });
  assert.equal(result.ok, true);
  assert.equal(result.question.type, 'single');
  assert.deepEqual(result.question.answer, ['A']);
  assert.equal(result.question.options[0].text, '80');
});

test('accepts type aliases such as 单选 / 多选', () => {
  assert.equal(validateQuestionInput({ type: '单选', stem: '题目内容', options: ['甲', '乙'], answer: 'A' }).question.type, 'single');
  assert.equal(
    validateQuestionInput({ type: '多选', stem: '题目内容', options: ['甲', '乙', '丙'], answer: ['A', 'C'] }).question.type,
    'multiple',
  );
});

test('rejects a question without a correct answer', () => {
  const result = validateQuestionInput({ type: 'single', stem: '题目内容', options: ['甲', '乙'], answer: [] });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((message) => message.includes('正确答案')));
});

test('rejects duplicate option keys', () => {
  const result = validateQuestionInput({
    type: 'single',
    stem: '题目内容',
    options: [{ key: 'A', text: '甲' }, { key: 'A', text: '乙' }],
    answer: 'A',
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((message) => message.includes('重复')));
});

test('rejects answers that are not a subset of option keys', () => {
  const result = validateQuestionInput({ type: 'single', stem: '题目内容', options: ['甲', '乙'], answer: 'C' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((message) => message.includes('子集')));
});

test('single choice cannot have more than one answer', () => {
  const result = validateQuestionInput({ type: 'single', stem: '题目内容', options: ['甲', '乙', '丙'], answer: ['A', 'B'] });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((message) => message.includes('1 个正确答案')));
});

test('judge questions get default 正确/错误 options', () => {
  const result = validateQuestionInput({ type: 'judge', stem: 'HTTP 是明文协议。', answer: 'A' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.question.options, [
    { key: 'A', text: '正确' },
    { key: 'B', text: '错误' },
  ]);
});

test('infers multiple choice when more than one answer and no type', () => {
  const result = validateQuestionInput({ stem: '题目内容', options: ['甲', '乙', '丙'], answer: ['A', 'B'] });
  assert.equal(result.ok, true);
  assert.equal(result.question.type, 'multiple');
});

test('rejects too-short stems', () => {
  const result = validateQuestionInput({ type: 'single', stem: '题', options: ['甲', '乙'], answer: 'A' });
  assert.equal(result.ok, false);
});

test('accepts fill questions with text answers and no options', () => {
  const result = validateQuestionInput({
    type: '填空',
    stem: 'HTTP 默认端口是 ____。',
    options: [],
    answer: '80 | 80端口',
    category: '网络',
  });
  assert.equal(result.ok, true);
  assert.equal(result.question.type, 'fill');
  assert.deepEqual(result.question.options, []);
  assert.deepEqual(result.question.answer, ['80', '80端口']);
});

test('infers fill when there are no options', () => {
  const result = validateQuestionInput({ stem: 'HTTP 默认端口是 ____。', answer: ['80'] });
  assert.equal(result.ok, true);
  assert.equal(result.question.type, 'fill');
});

test('accepts short answer questions and preserves reference text', () => {
  const result = validateQuestionInput({
    type: '简答题',
    stem: '简述 HTTP 与 HTTPS 的区别。',
    answer: 'HTTPS 通过 TLS 加密传输，HTTP 是明文传输。',
    category: '网络',
  });
  assert.equal(result.ok, true);
  assert.equal(result.question.type, 'short');
  assert.deepEqual(result.question.options, []);
  assert.deepEqual(result.question.answer, ['HTTPS 通过 TLS 加密传输，HTTP 是明文传输。']);
});

test('infers short answer when no options and no answer, and supports lenient validation', () => {
  const result = validateQuestionInput({ stem: '什么是闭包？' }, { requireAnswer: false });
  assert.equal(result.ok, true);
  assert.equal(result.question.type, 'short');
  assert.deepEqual(result.question.answer, []);
});

test('short answer requires a reference answer by default', () => {
  const result = validateQuestionInput({ type: 'short', stem: '什么是闭包？' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((message) => message.includes('参考答案')));
});
