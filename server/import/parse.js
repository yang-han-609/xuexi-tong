import path from 'node:path';
import { enrichQuestionDrafts, extractQuestionsWithAI } from '../ai/index.js';
import { validateQuestionInput } from '../validate.js';
import { extractText } from './extract.js';

const QUESTION_START = /^\s*(?:第\s*)?(\d{1,3})\s*[.、．)）]\s*(.*)$/;
const OPTION_START = /^\s*([A-Ha-h])\s*[.、．)）]\s*(.*)$/;
const ANSWER_START = /^\s*(?:答案|正确答案|参考答案)\s*[：:]\s*(.*)$/;
const ANALYSIS_START = /^\s*(?:解析|分析|答案解析)\s*[：:]\s*(.*)$/;
const CATEGORY_START = /^\s*(?:#{1,4}\s*|分类\s*[：:]\s*|[（(]?[一二三四五六七八九十]+[）)、.．]\s*)(.+?)\s*$/;

function normalizeText(text) {
  let value = String(text || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
  value = value.replace(/([^\n])\s+(?=[A-H][.、．)）]\s*)/g, '$1\n');
  value = value.replace(/([。？?！!；;])\s*(?=[A-H][.、．)）]\s*)/g, '$1\n');
  value = value.replace(/\s+(?=(?:答案|正确答案|参考答案|解析|分析)\s*[：:])/g, '\n');
  return value;
}

function parseAnswer(raw) {
  const compact = String(raw || '').replace(/[\s,，、;；。]/g, '').toUpperCase();
  if (!compact) return [];
  if (/正确|对|TRUE/.test(compact)) return ['A'];
  if (/错误|错|FALSE/.test(compact)) return ['B'];
  return [...new Set(compact.match(/[A-H]/g) || [])].sort();
}

function parseFillAnswer(raw) {
  return [...new Set(String(raw || '').split(/[|｜;；]/).map((item) => item.trim()).filter(Boolean))];
}

function buildQuestion(current, category) {
  const stem = current.stemParts
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/[（(]\s*[）)]\s*$/, '')
    .trim();

  let type;
  let options = current.options;
  let answer;

  if (!options.length) {
    if (/^(?:正确|对|TRUE|错误|错|FALSE)$/i.test(current.answerRaw.trim())) {
      type = 'judge';
      options = [
        { key: 'A', text: '正确' },
        { key: 'B', text: '错误' },
      ];
      answer = /错误|错|FALSE/i.test(current.answerRaw) ? ['B'] : ['A'];
    } else {
      answer = parseFillAnswer(current.answerRaw);
    }
  } else {
    answer = parseAnswer(current.answerRaw);
  }

  const checked = validateQuestionInput(
    {
      type,
      stem,
      options,
      answer,
      analysis: current.analysisParts.join(' ').replace(/\s+/g, ' ').trim(),
      category,
      difficulty: 'medium',
    },
    { requireAnswer: false },
  );

  if (!checked.ok) {
    return {
      ok: false,
      stem: stem.slice(0, 100),
      errors: checked.errors,
    };
  }

  return {
    ok: true,
    question: {
      ...checked.question,
      source: 'rule',
    },
  };
}

export function parseRuleQuestions(text) {
  const lines = normalizeText(text).split('\n');
  const results = [];
  let current = null;
  let category = '未分类';

  const flush = () => {
    if (!current) return;
    if (!current.stemParts.join('').trim()) {
      current = null;
      return;
    }
    results.push(buildQuestion(current, current.category || category));
    current = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (
      CATEGORY_START.test(line) &&
      !QUESTION_START.test(line) &&
      !OPTION_START.test(line) &&
      !ANSWER_START.test(line) &&
      !ANALYSIS_START.test(line)
    ) {
      flush();
      category = line.replace(CATEGORY_START, '$1').trim().slice(0, 40) || '未分类';
      continue;
    }

    const questionMatch = line.match(QUESTION_START);
    if (questionMatch) {
      flush();
      current = {
        stemParts: [questionMatch[2] || ''],
        options: [],
        answerRaw: '',
        analysisParts: [],
        category,
      };
      continue;
    }

    if (!current) continue;

    const optionMatch = line.match(OPTION_START);
    if (optionMatch) {
      current.options.push({ key: optionMatch[1].toUpperCase(), text: optionMatch[2].trim() });
      continue;
    }

    const answerMatch = line.match(ANSWER_START);
    if (answerMatch && !current.answerRaw) {
      current.answerRaw = answerMatch[1].trim();
      continue;
    }

    const analysisMatch = line.match(ANALYSIS_START);
    if (analysisMatch) {
      current.analysisParts.push(analysisMatch[1].trim());
      continue;
    }

    if (current.answerRaw) {
      current.analysisParts.push(line);
    } else if (!current.options.length) {
      current.stemParts.push(line);
    }
  }
  flush();

  const drafts = [];
  const failed = [];
  const seen = new Set();

  results.forEach((result, index) => {
    if (!result.ok) {
      failed.push({ index: index + 1, stem: result.stem, errors: result.errors });
      return;
    }
    const key = result.question.stem.replace(/\s+/g, '');
    if (seen.has(key)) {
      failed.push({ index: index + 1, stem: result.question.stem.slice(0, 80), errors: ['题干重复'] });
      return;
    }
    seen.add(key);
    drafts.push(result.question);
  });

  return {
    drafts,
    failed,
    mode: 'rule',
    warnings: drafts.length
      ? []
      : ['未识别到题目。若 PDF 是扫描件/图片版，请先转换为文字版；也可确认文档包含“1. 题干 / A. 选项 / 答案：B”这类结构。'],
  };
}

function parseJsonQuestions(text) {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : Array.isArray(data.questions) ? data.questions : [];
  const drafts = [];
  const failed = [];
  const seen = new Set();

  list.forEach((raw, index) => {
    const checked = validateQuestionInput(raw, { requireAnswer: false });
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
    drafts.push({ ...checked.question, source: 'import' });
  });

  return { drafts, failed, mode: 'json', warnings: [] };
}

async function completeDrafts(result, { userId }) {
  const drafts = result.drafts || [];
  const warnings = [...(result.warnings || [])];
  const missing = () => drafts.filter((draft) => !(draft.answer || []).length || !draft.analysis).length;
  const before = missing();

  if (before) {
    try {
      const pending = drafts.filter((draft) => !(draft.answer || []).length || !draft.analysis);
      const { error } = await enrichQuestionDrafts(pending, { userId });
      if (error) warnings.push(error);
      const filled = before - missing();
      if (filled > 0) warnings.push(`AI 已为 ${filled} 道题补全答案或解析。`);
    } catch (error) {
      warnings.push(`无法补全缺失的答案或解析：${error.message}`);
    }
  }

  return { ...result, drafts, warnings };
}

function finalizeDrafts(result) {
  const drafts = [];
  const failed = [...(result.failed || [])];

  for (const raw of result.drafts || []) {
    const checked = validateQuestionInput(raw);
    if (!checked.ok) {
      failed.push({ index: failed.length + 1, stem: String(raw.stem || '').slice(0, 80), errors: checked.errors });
      continue;
    }
    drafts.push({ ...raw, ...checked.question });
  }

  return { ...result, drafts, failed };
}

export async function parseDocument({ buffer, filename, parseMode = 'rule', userId }) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  const text = await extractText(buffer, filename);
  if (!text.trim()) throw new Error('没有从文档中提取到文本');
  if (text.length > 200000) throw new Error('文档文本超过 20 万字符，请拆分后再导入');

  let parsed;
  if (ext === '.json') {
    parsed = parseJsonQuestions(text);
  } else if (parseMode === 'ai') {
    try {
      const result = await extractQuestionsWithAI(text, { userId });
      if (result.drafts.length || result.failed.length) {
        parsed = {
          drafts: result.drafts,
          failed: result.failed,
          mode: 'ai',
          warnings: result.warnings || [],
        };
      } else {
        const fallback = parseRuleQuestions(text);
        parsed = {
          ...fallback,
          warnings: ['AI 没有识别到题目，已自动使用规则解析。', ...(result.warnings || []), ...fallback.warnings],
        };
      }
    } catch (error) {
      const fallback = parseRuleQuestions(text);
      parsed = {
        ...fallback,
        warnings: [`AI 解析失败，已自动使用规则解析：${error.message}`, ...fallback.warnings],
      };
    }
  } else {
    parsed = parseRuleQuestions(text);
  }

  const limited = limitQuestions(parsed);
  const completed = await completeDrafts(limited, { userId });
  return finalizeDrafts(completed);
}

function limitQuestions(result) {
  if (result.drafts.length <= 200) return result;
  return {
    ...result,
    drafts: result.drafts.slice(0, 200),
    warnings: [...result.warnings, '题目超过 200 道，仅保留前 200 道，请拆分文档后重新导入。'],
  };
}
