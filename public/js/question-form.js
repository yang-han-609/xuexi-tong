import {
  attachAutocomplete,
  enhanceFloatingLabels,
  escapeHtml,
  openModal,
  setFieldError,
} from './common.js';

const KEYS = ['A', 'B', 'C', 'D'];

export function openQuestionForm({
  initial = null,
  title = '新增题目',
  submitText = '保存',
  categories = [],
  onSubmit,
} = {}) {
  const optionTexts = KEYS.map(
    (key) => initial?.options?.find((option) => option.key === key)?.text || '',
  );
  const answerSet = new Set(initial?.answer || []);
  const type = initial?.type || 'single';

  const body = `
    <div class="form-row">
      <div class="field">
        <label>题型</label>
        <div class="choice-group" id="qf-type-group">
          ${[
            ['single', '单选题'],
            ['multiple', '多选题'],
            ['judge', '判断题'],
            ['fill', '填空题'],
            ['short', '简答题'],
          ]
            .map(
              ([value, text]) => `
                <label class="choice-pill">
                  <input type="radio" name="qf-type" value="${value}" ${type === value ? 'checked' : ''}>
                  ${text}
                </label>
              `,
            )
            .join('')}
        </div>
      </div>
      <div class="field">
        <label>难度</label>
        <div class="choice-group" id="qf-difficulty-group">
          ${[
            ['easy', '简单'],
            ['medium', '中等'],
            ['hard', '困难'],
          ]
            .map(
              ([value, text]) => `
                <label class="choice-pill">
                  <input type="radio" name="qf-difficulty" value="${value}" ${(initial?.difficulty || 'medium') === value ? 'checked' : ''}>
                  ${text}
                </label>
              `,
            )
            .join('')}
        </div>
      </div>
    </div>
    <div class="field">
      <label for="qf-stem">题干</label>
      <textarea class="textarea" id="qf-stem" maxlength="1000" placeholder="输入题干，支持中文标点">${escapeHtml(initial?.stem || '')}</textarea>
    </div>
    <div class="field" id="qf-options-wrap">
      <label>选项与答案</label>
      <div id="qf-options">
        ${KEYS.map(
          (key, index) => `
            <div class="option-editor" data-key-row="${key}">
              <span class="key">${key}</span>
              <input class="input qf-option" data-key="${key}" type="text" maxlength="500" placeholder="选项 ${key}" value="${escapeHtml(optionTexts[index])}">
              <label class="answer-check"><input class="qf-answer" type="checkbox" value="${key}" ${answerSet.has(key) ? 'checked' : ''}>正确</label>
            </div>
          `,
        ).join('')}
      </div>
      <p class="hint">单选和判断只能勾选一个正确答案；多选至少勾选两个。</p>
    </div>
    <div class="field" id="qf-fill-wrap" hidden>
      <label for="qf-fill-answer">填空答案</label>
      <input class="input" id="qf-fill-answer" maxlength="200" value="${escapeHtml((initial?.answer || []).join(' | '))}" placeholder="例如：80">
      <p class="hint">多个可接受答案用 | 分隔，例如：80 | 80端口；匹配时不区分大小写。</p>
    </div>
    <div class="field" id="qf-short-wrap" hidden>
      <label for="qf-short-answer">参考答案</label>
      <textarea class="textarea" id="qf-short-answer" rows="4" maxlength="2000" placeholder="填写评分参考的答案要点，每行一条">${escapeHtml((initial?.answer || []).join('\n'))}</textarea>
      <p class="hint">简答题提交后由 AI 参考这份答案评分，可写多条要点。</p>
    </div>
    <div class="form-row">
      <div class="field">
        <label for="qf-category">分类</label>
        <input class="input" id="qf-category" list="qf-categories" maxlength="40" value="${escapeHtml(initial?.category || '')}" placeholder="例如：数据库">
        <datalist id="qf-categories">
          ${categories.map((category) => `<option value="${escapeHtml(category)}"></option>`).join('')}
        </datalist>
      </div>
      <div class="field">
        <label for="qf-analysis">解析</label>
        <textarea class="textarea" id="qf-analysis" maxlength="5000" placeholder="可选：写清楚为什么选它">${escapeHtml(initial?.analysis || '')}</textarea>
      </div>
    </div>
    <p class="error-text" id="qf-error" role="alert"></p>
  `;

  const modal = openModal({
    title,
    body,
    wide: true,
    footer: `
      <button class="btn btn-secondary btn-sm" type="button" data-cancel>取消</button>
      <button class="btn btn-primary btn-sm" type="button" data-save>${escapeHtml(submitText)}</button>
    `,
  });

  const root = modal.element;
  const typeGroup = root.querySelector('#qf-type-group');
  const error = root.querySelector('#qf-error');
  const save = root.querySelector('[data-save]');
  const stemInput = root.querySelector('#qf-stem');
  const categoryInput = root.querySelector('#qf-category');
  const getType = () => typeGroup.querySelector('input[name="qf-type"]:checked')?.value || 'single';

  enhanceFloatingLabels(root);
  attachAutocomplete(categoryInput, () => categories);

  stemInput.addEventListener('blur', () => {
    setFieldError(stemInput, stemInput.value.trim().length >= 2 ? '' : '题干至少 2 个字');
  });
  stemInput.addEventListener('input', () => {
    if (stemInput.classList.contains('is-invalid') && stemInput.value.trim().length >= 2) {
      setFieldError(stemInput, '');
    }
  });

  const optionInput = (key) => root.querySelector(`.qf-option[data-key="${key}"]`);
  const answerInput = (key) => root.querySelector(`.qf-answer[value="${key}"]`);

  function applyType() {
    const type = getType();
    const isJudge = type === 'judge';
    const isFill = type === 'fill';
    const isShort = type === 'short';
    root.querySelector('#qf-options-wrap').hidden = isFill || isShort;
    root.querySelector('#qf-fill-wrap').hidden = !isFill;
    root.querySelector('#qf-short-wrap').hidden = !isShort;
    if (isFill || isShort) return;

    for (const key of ['C', 'D']) {
      const input = optionInput(key);
      input.disabled = isJudge;
      if (isJudge) input.value = '';
      answerInput(key).disabled = isJudge;
      if (isJudge) answerInput(key).checked = false;
    }
    const a = optionInput('A');
    const b = optionInput('B');
    a.readOnly = isJudge;
    b.readOnly = isJudge;
    if (isJudge) {
      a.value = '正确';
      b.value = '错误';
      if (!answerInput('A').checked && !answerInput('B').checked) answerInput('A').checked = true;
    } else {
      a.readOnly = false;
      b.readOnly = false;
    }
    if (type !== 'multiple') {
      const checked = root.querySelectorAll('.qf-answer:checked');
      checked.forEach((input, index) => {
        if (index > 0) input.checked = false;
      });
    }
  }

  typeGroup.addEventListener('change', applyType);

  root.querySelectorAll('.qf-answer').forEach((input) => {
    input.addEventListener('change', () => {
      if (getType() === 'multiple') return;
      if (input.checked) {
        root.querySelectorAll('.qf-answer').forEach((other) => {
          if (other !== input) other.checked = false;
        });
      }
    });
  });

  root.querySelector('[data-cancel]')?.addEventListener('click', modal.close);

  save?.addEventListener('click', async () => {
    error.textContent = '';
    const stem = stemInput.value.trim();
    if (stem.length < 2) {
      setFieldError(stemInput, '题干至少 2 个字');
      stemInput.focus();
      return;
    }
    setFieldError(stemInput, '');

    const type = getType();
    let options = [];
    let answer = [];

    if (type === 'short') {
      answer = [...new Set(
        root
          .querySelector('#qf-short-answer')
          .value.split(/\n+/)
          .map((item) => item.trim())
          .filter(Boolean),
      )];
      if (!answer.length) {
        error.textContent = '请填写参考答案';
        return;
      }
      if (answer.length > 5) {
        error.textContent = '简答题参考答案最多 5 条';
        return;
      }
    } else if (type === 'fill') {
      answer = [...new Set(
        root
          .querySelector('#qf-fill-answer')
          .value.split(/[|｜\n;；]+/)
          .map((item) => item.trim())
          .filter(Boolean),
      )];
      if (!answer.length) {
        error.textContent = '请填写填空答案';
        return;
      }
      if (answer.length > 10) {
        error.textContent = '填空题最多设置 10 个可接受答案';
        return;
      }
    } else {
      for (const key of KEYS) {
        const text = optionInput(key).value.trim();
        if (!text) continue;
        options.push({ key, text });
      }
      if (options.length < 2) {
        error.textContent = '至少填写两个选项';
        return;
      }

      answer = [...root.querySelectorAll('.qf-answer:checked')].map((input) => input.value);
      if (!answer.length) {
        error.textContent = '请勾选正确答案';
        return;
      }
      if (['single', 'judge'].includes(type) && answer.length !== 1) {
        error.textContent = '单选或判断只能有一个正确答案';
        return;
      }
      if (type === 'multiple' && answer.length < 2) {
        error.textContent = '多选题至少勾选两个正确答案';
        return;
      }
    }

    const payload = {
      type,
      stem,
      options,
      answer,
      category: categoryInput.value.trim() || '未分类',
      difficulty:
        root.querySelector('input[name="qf-difficulty"]:checked')?.value || 'medium',
      analysis: root.querySelector('#qf-analysis').value.trim(),
    };

    save.disabled = true;
    save.textContent = '保存中…';
    try {
      await onSubmit(payload);
      modal.close();
    } catch (err) {
      error.textContent = err.message;
      save.disabled = false;
      save.textContent = submitText;
    }
  });

  applyType();
}
