const TYPE_ALIASES = new Map([
  ['single', 'single'],
  ['单选', 'single'],
  ['单选题', 'single'],
  ['multiple', 'multiple'],
  ['多选', 'multiple'],
  ['多选题', 'multiple'],
  ['judge', 'judge'],
  ['判断', 'judge'],
  ['判断题', 'judge'],
  ['fill', 'fill'],
  ['填空', 'fill'],
  ['填空题', 'fill'],
  ['short', 'short'],
  ['简答', 'short'],
  ['简答题', 'short'],
  ['问答', 'short'],
  ['问答题', 'short'],
  ['essay', 'short'],
]);

const DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
const OPTION_KEYS = 'ABCDEFGH';

function normalizeOptions(options) {
  if (!Array.isArray(options)) return [];
  return options.map((option, index) => {
    if (typeof option === 'string') {
      return { key: OPTION_KEYS[index], text: option.trim() };
    }
    return {
      key: String(option?.key || OPTION_KEYS[index]).trim().toUpperCase(),
      text: String(option?.text ?? '').trim(),
    };
  });
}

function normalizeAnswerInput(answer) {
  if (Array.isArray(answer)) return answer;
  return String(answer ?? '').split(/[,，、;；\s]+/);
}

function normalizeFillAnswers(answer) {
  const list = Array.isArray(answer) ? answer : String(answer ?? '').split(/[|｜\n;；]+/);
  return [...new Set(list.map((item) => String(item).trim().toUpperCase()).filter(Boolean))];
}

function normalizeShortAnswers(answer) {
  const list = Array.isArray(answer) ? answer : [answer];
  return [...new Set(list.map((item) => String(item ?? '').trim()).filter(Boolean))];
}

function looksLikeShort(stem, answer) {
  if (/_{2,}|（\s*）|\(\s*\)/.test(stem)) return false;
  if (/简述|简答|说明|解释|比较|论述|为什么|如何|试述|分析|请写|列举|谈谈|什么|区别|原理|过程|作用|优缺点/.test(stem)) {
    return true;
  }
  if (!answer.length) return true;
  return answer.join('').length > 30;
}

function inferType(options, answer, stem) {
  if (!options.length) {
    if (answer.length === 1 && /^(正确|对|TRUE|错误|错|FALSE)$/i.test(answer[0])) return 'judge';
    return looksLikeShort(stem, answer) ? 'short' : 'fill';
  }
  const texts = options.map((option) => option.text);
  if (options.length === 2 && texts.includes('正确') && texts.includes('错误')) return 'judge';
  return answer.length > 1 ? 'multiple' : 'single';
}

export function validateQuestionInput(input = {}, { requireAnswer = true } = {}) {
  const errors = [];
  const rawType = String(input.type || '').trim();
  let type = TYPE_ALIASES.get(rawType.toLowerCase()) || TYPE_ALIASES.get(rawType) || '';

  const stem = String(input.stem ?? '').trim();
  if (stem.length < 2 || stem.length > 1000) errors.push('题干长度需在 2–1000 字之间');

  let options = normalizeOptions(input.options);
  const answerInput = normalizeAnswerInput(input.answer)
    .map((item) => String(item).trim())
    .filter(Boolean);
  if (!type) type = inferType(options, answerInput, stem);
  if (type === 'judge' && options.length === 0) {
    options = [
      { key: 'A', text: '正确' },
      { key: 'B', text: '错误' },
    ];
  }

  const isFill = type === 'fill';
  const isShort = type === 'short';
  if (isFill || isShort) options = [];
  const answer = isShort
    ? normalizeShortAnswers(input.answer)
    : isFill
      ? normalizeFillAnswers(input.answer)
      : [...new Set(answerInput.map((item) => item.toUpperCase()))].sort();

  if (isShort) {
    if (requireAnswer && !answer.length) errors.push('必须设置参考答案');
    if (answer.length > 5) errors.push('简答题参考答案最多 5 条');
    if (answer.some((item) => item.length < 1 || item.length > 2000)) {
      errors.push('简答题参考答案需在 1–2000 字之间');
    }
  } else if (isFill) {
    if (requireAnswer && !answer.length) errors.push('必须设置正确答案');
    if (answer.length > 10) errors.push('填空题可接受答案最多 10 个');
    if (answer.some((item) => item.length < 1 || item.length > 200)) {
      errors.push('填空答案需在 1–200 字之间');
    }
  } else {
    if (options.length < 2 || options.length > 8) errors.push('选项数量需在 2–8 个之间');
    const keys = options.map((option) => option.key);
    if (new Set(keys).size !== keys.length) errors.push('选项键不能重复');
    if (options.some((option) => !/^[A-H]$/.test(option.key))) errors.push('选项键必须是 A–H');
    if (options.some((option) => option.text.length < 1 || option.text.length > 500)) {
      errors.push('每个选项文本需在 1–500 字之间');
    }
    if (requireAnswer && !answer.length) errors.push('必须设置正确答案');
    if (answer.length && answer.some((item) => !keys.includes(item))) errors.push('答案必须是选项键的子集');
    if (answer.length && (type === 'single' || type === 'judge') && answer.length !== 1) {
      errors.push('单选题/判断题只能有 1 个正确答案');
    }
    if (type === 'judge' && options.length !== 2) errors.push('判断题必须有 2 个选项');
  }

  const category = String(input.category || '未分类').trim().slice(0, 40) || '未分类';
  const difficulty = DIFFICULTIES.has(String(input.difficulty)) ? String(input.difficulty) : 'medium';
  const analysis = String(input.analysis ?? '').trim().slice(0, 5000);

  return {
    ok: errors.length === 0,
    errors,
    question: {
      type: type || 'single',
      stem,
      options,
      answer,
      analysis,
      category,
      difficulty,
    },
  };
}

export function isQuestionType(type) {
  return ['single', 'multiple', 'judge', 'fill', 'short'].includes(type);
}
