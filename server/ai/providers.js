function trimBase(baseUrl) {
  return String(baseUrl || '').replace(/\/+$/, '');
}

function openaiUrl(baseUrl) {
  const base = trimBase(baseUrl);
  if (/\/chat\/completions$/.test(base)) return base;
  if (/\/v1$/.test(base)) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
}

function anthropicUrl(baseUrl) {
  const base = trimBase(baseUrl);
  if (/\/v1\/messages$/.test(base)) return base;
  if (/\/v1$/.test(base)) return `${base}/messages`;
  return `${base}/v1/messages`;
}

function geminiUrl(baseUrl, modelId, stream) {
  const base = trimBase(baseUrl);
  const root = /\/v1beta$/.test(base) ? base : `${base}/v1beta`;
  const action = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  return `${root}/models/${encodeURIComponent(modelId)}:${action}`;
}

function timeoutSignal(model, signal) {
  const signals = [AbortSignal.timeout(model.timeoutMs || 60000)];
  if (signal) signals.push(signal);
  if (signals.length > 1 && typeof AbortSignal.any === 'function') return AbortSignal.any(signals);
  return signals[0];
}

async function readError(response) {
  const text = await response.text().catch(() => '');
  return `模型接口返回 ${response.status}${text ? `：${text.slice(0, 300)}` : ''}`;
}

async function* iterateLines(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).replace(/\r$/, '');
      buffer = buffer.slice(index + 1);
      if (line) yield line;
    }
  }
  const tail = buffer.trim();
  if (tail) yield tail;
}

async function callOpenAI(model, messages, options) {
  const body = {
    model: model.modelId,
    messages,
    temperature: options.temperature ?? model.temperature ?? 0.7,
    max_tokens: options.maxTokens ?? model.maxTokens ?? 1200,
    stream: false,
  };
  if (options.jsonMode && model.supportsJson) body.response_format = { type: 'json_object' };

  const response = await fetch(openaiUrl(model.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${model.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: timeoutSignal(model, options.signal),
  });
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

async function callAnthropic(model, messages, options) {
  const system = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n');
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({ role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content }));

  const response = await fetch(anthropicUrl(model.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': model.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: model.modelId,
      system,
      messages: contents,
      max_tokens: options.maxTokens ?? model.maxTokens ?? 1200,
      temperature: options.temperature ?? model.temperature ?? 0.7,
    }),
    signal: timeoutSignal(model, options.signal),
  });
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json();
  return data.content?.map((item) => item.text).join('') || '';
}

async function callGemini(model, messages, options) {
  const system = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n');
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));

  const response = await fetch(geminiUrl(model.baseUrl, model.modelId, false), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': model.apiKey,
    },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: {
        temperature: options.temperature ?? model.temperature ?? 0.7,
        maxOutputTokens: options.maxTokens ?? model.maxTokens ?? 1200,
      },
    }),
    signal: timeoutSignal(model, options.signal),
  });
  if (!response.ok) throw new Error(await readError(response));
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text).join('') || '';
}

export async function callModel(model, messages, options = {}) {
  if (model.provider === 'anthropic') return callAnthropic(model, messages, options);
  if (model.provider === 'gemini') return callGemini(model, messages, options);
  return callOpenAI(model, messages, options);
}

async function streamOpenAI(model, messages, options, onDelta) {
  const body = {
    model: model.modelId,
    messages,
    temperature: options.temperature ?? model.temperature ?? 0.7,
    max_tokens: options.maxTokens ?? model.maxTokens ?? 1200,
    stream: true,
  };
  const response = await fetch(openaiUrl(model.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${model.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: timeoutSignal(model, options.signal),
  });
  if (!response.ok) throw new Error(await readError(response));

  let full = '';
  for await (const line of iterateLines(response.body)) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    try {
      const json = JSON.parse(payload);
      const delta = json.choices?.[0]?.delta?.content;
      if (delta) {
        full += delta;
        onDelta(delta);
      }
    } catch {
      // ignore malformed keep-alive chunks
    }
  }
  return full;
}

async function streamAnthropic(model, messages, options, onDelta) {
  const system = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n');
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({ role: message.role === 'assistant' ? 'assistant' : 'user', content: message.content }));

  const response = await fetch(anthropicUrl(model.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': model.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: model.modelId,
      system,
      messages: contents,
      max_tokens: options.maxTokens ?? model.maxTokens ?? 1200,
      temperature: options.temperature ?? model.temperature ?? 0.7,
      stream: true,
    }),
    signal: timeoutSignal(model, options.signal),
  });
  if (!response.ok) throw new Error(await readError(response));

  let full = '';
  for await (const line of iterateLines(response.body)) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload) continue;
    try {
      const json = JSON.parse(payload);
      if (json.type === 'content_block_delta' && json.delta?.text) {
        full += json.delta.text;
        onDelta(json.delta.text);
      }
    } catch {
      // ignore malformed chunks
    }
  }
  return full;
}

async function streamGemini(model, messages, options, onDelta) {
  const system = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n');
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));

  const response = await fetch(geminiUrl(model.baseUrl, model.modelId, true), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': model.apiKey,
    },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: {
        temperature: options.temperature ?? model.temperature ?? 0.7,
        maxOutputTokens: options.maxTokens ?? model.maxTokens ?? 1200,
      },
    }),
    signal: timeoutSignal(model, options.signal),
  });
  if (!response.ok) throw new Error(await readError(response));

  let full = '';
  for await (const line of iterateLines(response.body)) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload) continue;
    try {
      const json = JSON.parse(payload);
      const text = json.candidates?.[0]?.content?.parts?.map((part) => part.text).join('') || '';
      if (text) {
        full += text;
        onDelta(text);
      }
    } catch {
      // ignore malformed chunks
    }
  }
  return full;
}

export async function streamModel(model, messages, options = {}, onDelta = () => {}) {
  if (model.provider === 'anthropic') return streamAnthropic(model, messages, options, onDelta);
  if (model.provider === 'gemini') return streamGemini(model, messages, options, onDelta);
  return streamOpenAI(model, messages, options, onDelta);
}
