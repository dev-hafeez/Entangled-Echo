// meta/llama-3.3-70b-instruct was retired by NVIDIA (HTTP 410); override with NVIDIA_MODEL.
const nvidiaModelName = () =>
  process.env.NVIDIA_MODEL?.trim() || 'nvidia/nemotron-3.5-lightning-30b-a3b';
const nvidiaApiUrl = () =>
  process.env.NVIDIA_API_URL?.trim() || 'https://integrate.api.nvidia.com/v1/chat/completions';

type JsonGenerationOptions = {
  geminiModels: string[];
  temperature: number;
  maxOutputTokens: number;
  timeoutMs?: number;
};

function parseJsonResponse<T>(text: string, validate: (value: unknown) => value is T): T | null {
  const cleaned = text
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  try {
    const parsed: unknown = JSON.parse(cleaned);
    return validate(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function generateJsonWithFallback<T>(
  prompt: string,
  options: JsonGenerationOptions,
  validate: (value: unknown) => value is T,
): Promise<T | null> {
  const timeoutMs = options.timeoutMs ?? 30000;
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();

  if (geminiApiKey) {
    for (const model of options.geminiModels) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiApiKey },
            signal: AbortSignal.timeout(timeoutMs),
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: options.temperature,
                responseMimeType: 'application/json',
                maxOutputTokens: options.maxOutputTokens,
              },
            }),
          },
        );

        if (!response.ok) {
          console.warn(`[llm] Gemini ${model} returned HTTP ${response.status}`);
          continue;
        }

        const data = await response.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        const parsed = typeof text === 'string' ? parseJsonResponse(text, validate) : null;
        if (parsed !== null) return parsed;
        console.warn(`[llm] Gemini ${model} returned invalid JSON for the requested response.`);
      } catch {
        console.warn(`[llm] Gemini ${model} request failed.`);
      }
    }
  }

  const nvidiaApiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!nvidiaApiKey) return null;

  const nvidiaModel = nvidiaModelName();

  try {
    const response = await fetch(nvidiaApiUrl(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${nvidiaApiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model: nvidiaModel,
        messages: [{ role: 'user', content: prompt }],
        temperature: options.temperature,
        max_tokens: options.maxOutputTokens,
      }),
    });

    if (!response.ok) {
      console.warn(`[llm] NVIDIA ${nvidiaModel} returned HTTP ${response.status}`);
      return null;
    }

    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    const parsed = typeof text === 'string' ? parseJsonResponse(text, validate) : null;
    if (parsed === null) {
      console.warn(`[llm] NVIDIA ${nvidiaModel} returned invalid JSON for the requested response.`);
    }
    return parsed;
  } catch {
    console.warn(`[llm] NVIDIA ${nvidiaModel} request failed.`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Conversational chat with tool calling (Gemini primary, NVIDIA NIM fallback)
// ---------------------------------------------------------------------------

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

export type ChatTool = {
  name: string;
  description: string;
  /** JSON schema for the arguments (type: object). Omit for no-argument tools. */
  parameters?: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown>;
};

export type ChatResult = {
  reply: string;
  provider: 'gemini' | 'nvidia';
  model: string;
  toolsUsed: string[];
};

type ChatOptions = {
  system: string;
  messages: ChatTurn[];
  tools: ChatTool[];
  temperature?: number;
  maxOutputTokens?: number;
  maxToolRounds?: number;
  timeoutMs?: number;
};

async function runTool(tools: ChatTool[], name: string, args: unknown): Promise<unknown> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return { error: `Unknown tool: ${name}` };
  try {
    const safeArgs = args && typeof args === 'object' ? (args as Record<string, unknown>) : {};
    return await tool.execute(safeArgs);
  } catch (error: any) {
    return { error: error?.message || 'Tool failed' };
  }
}

async function chatWithGemini(
  apiKey: string,
  model: string,
  opts: ChatOptions,
): Promise<ChatResult> {
  const contents: any[] = opts.messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));
  const functionDeclarations = opts.tools.map((t) => ({
    name: t.name,
    description: t.description,
    ...(t.parameters ? { parameters: t.parameters } : {}),
  }));
  const toolsUsed: string[] = [];

  for (let round = 0; round <= (opts.maxToolRounds ?? 4); round++) {
    const request = () =>
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents,
          tools: functionDeclarations.length ? [{ functionDeclarations }] : undefined,
          generationConfig: {
            temperature: opts.temperature ?? 0.6,
            maxOutputTokens: opts.maxOutputTokens ?? 1200,
          },
        }),
      });
    let response = await request();
    // Gemini often returns a transient 503/429; one quick retry is far cheaper
    // than falling through to a slower model.
    if (response.status === 503 || response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      response = await request();
    }
    if (!response.ok) throw new Error(`Gemini ${model} HTTP ${response.status}`);
    const data = await response.json();
    const parts: any[] = data?.candidates?.[0]?.content?.parts || [];
    const calls = parts.filter((p) => p.functionCall);

    if (!calls.length) {
      const text = parts
        .map((p) => p.text || '')
        .join('')
        .trim();
      if (!text) throw new Error(`Gemini ${model} returned an empty reply`);
      return { reply: text, provider: 'gemini', model, toolsUsed };
    }

    // Echo the model's turn (keeps thought signatures intact), then answer each call.
    contents.push({ role: 'model', parts });
    const responses = await Promise.all(
      calls.map(async (p) => {
        toolsUsed.push(p.functionCall.name);
        const result = await runTool(opts.tools, p.functionCall.name, p.functionCall.args);
        return { functionResponse: { name: p.functionCall.name, response: { result } } };
      }),
    );
    contents.push({ role: 'user', parts: responses });
  }
  throw new Error(`Gemini ${model} exceeded tool-call rounds`);
}

async function chatWithNvidia(apiKey: string, opts: ChatOptions): Promise<ChatResult> {
  const model = nvidiaModelName();
  const url = nvidiaApiUrl();
  const messages: any[] = [{ role: 'system', content: opts.system }, ...opts.messages];
  const tools = opts.tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters || { type: 'object', properties: {} },
    },
  }));
  const toolsUsed: string[] = [];

  for (let round = 0; round <= (opts.maxToolRounds ?? 4); round++) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
      body: JSON.stringify({
        model,
        messages,
        tools: tools.length ? tools : undefined,
        temperature: opts.temperature ?? 0.6,
        max_tokens: opts.maxOutputTokens ?? 1200,
      }),
    });
    if (!response.ok) throw new Error(`NVIDIA ${model} HTTP ${response.status}`);
    const data = await response.json();
    const message = data?.choices?.[0]?.message;
    const calls: any[] = message?.tool_calls || [];

    if (!calls.length) {
      const text = typeof message?.content === 'string' ? message.content.trim() : '';
      if (!text) throw new Error(`NVIDIA ${model} returned an empty reply`);
      return { reply: text, provider: 'nvidia', model, toolsUsed };
    }

    messages.push({ role: 'assistant', content: message.content || '', tool_calls: calls });
    for (const call of calls) {
      if (call.function?.name) toolsUsed.push(call.function.name);
      let args: unknown = {};
      try {
        args = JSON.parse(call.function?.arguments || '{}');
      } catch {}
      const result = await runTool(opts.tools, call.function?.name, args);
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(result).slice(0, 12000),
      });
    }
  }
  throw new Error(`NVIDIA ${model} exceeded tool-call rounds`);
}

/** Chat with tool calling: tries each Gemini model, then NVIDIA NIM. */
export async function chatWithTools(opts: ChatOptions): Promise<ChatResult> {
  const errors: string[] = [];
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const models = (
      process.env.GEMINI_CHAT_MODELS || 'gemini-3.1-flash-lite,gemini-flash-lite-latest'
    )
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);
    for (const model of models) {
      try {
        return await chatWithGemini(geminiKey, model, opts);
      } catch (error: any) {
        errors.push(error.message);
        console.warn(`[llm] chat: ${error.message}`);
      }
    }
  }
  const nvidiaKey = process.env.NVIDIA_API_KEY?.trim();
  if (nvidiaKey) {
    try {
      return await chatWithNvidia(nvidiaKey, opts);
    } catch (error: any) {
      errors.push(error.message);
      console.warn(`[llm] chat: ${error.message}`);
    }
  }
  throw Object.assign(
    new Error(
      errors.length
        ? 'All chat providers failed. Try again shortly.'
        : 'No chat provider configured: set GEMINI_API_KEY or NVIDIA_API_KEY.',
    ),
    { status: 503 },
  );
}
