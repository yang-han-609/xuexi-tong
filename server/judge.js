export function normalizeAnswer(answer) {
  if (!Array.isArray(answer)) return [];
  return [...new Set(answer.map((item) => String(item).trim().toUpperCase()).filter(Boolean))].sort();
}

function normalizeRawAnswer(answer) {
  const list = Array.isArray(answer) ? answer : [answer];
  return [...new Set(list.map((item) => String(item ?? '').trim()).filter(Boolean))];
}

export function normalizeAnswerForType(answer, type) {
  if (type === 'short') return normalizeRawAnswer(answer);
  return normalizeAnswer(answer);
}

export function isCorrect(question, userAnswer) {
  if (question.type === 'short') return false;

  const correct = normalizeAnswer(question.answer);
  const given = normalizeAnswer(userAnswer);

  if (question.type === 'fill') {
    return given.length === 1 && correct.includes(given[0]);
  }

  if (correct.length !== given.length) return false;
  return correct.every((item, index) => item === given[index]);
}

export function hydrateQuestion(row) {
  if (!row) return null;
  return {
    ...row,
    options: typeof row.options === 'string' ? JSON.parse(row.options) : row.options,
    answer: typeof row.answer === 'string' ? JSON.parse(row.answer) : row.answer,
    aiGenerated: Boolean(row.aiGenerated),
  };
}

export function toPublicQuestion(row) {
  const question = hydrateQuestion(row);
  if (!question) return null;
  return {
    id: question.id,
    type: question.type,
    stem: question.stem,
    options: question.options,
    category: question.category,
    difficulty: question.difficulty,
    visibility: question.visibility,
    ownerId: question.ownerId,
    status: question.status,
    source: question.source,
  };
}

export function toFullQuestion(row) {
  const question = hydrateQuestion(row);
  if (!question) return null;
  return {
    id: question.id,
    type: question.type,
    stem: question.stem,
    options: question.options,
    answer: question.answer,
    analysis: question.analysis,
    category: question.category,
    difficulty: question.difficulty,
    visibility: question.visibility,
    ownerId: question.ownerId,
    status: question.status,
    source: question.source,
    aiGenerated: question.aiGenerated,
  };
}

export function gradeQuestions(questions, answerMap) {
  return questions.map((row) => {
    const question = hydrateQuestion(row);
    const userAnswer = normalizeAnswerForType(answerMap[question.id] || [], question.type);
    return {
      question,
      userAnswer,
      isCorrect: isCorrect(question, userAnswer),
    };
  });
}
