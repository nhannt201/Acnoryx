type ModelInfo = {
  name: string
  size?: string
  modified?: string
  supportsTools?: boolean
  supportsImages?: boolean
  contextLength?: number
}

type ModelCapabilities = {
  supportsTools: boolean
  supportsImages: boolean
  contextLength: number | null
}

type StreamedToolCall = {
  id?: string
  name: string
  argumentsText: string
}

const DEFAULT_URLS = {
  ollama: 'http://localhost:11434',
  lmstudio: 'http://localhost:1234'
}

const CONTEXT_LENGTH_KEYS = [
  'context_length',
  'contextLength',
  'max_context_length',
  'maxContextLength',
  'context_window',
  'contextWindow',
  'max_sequence_length',
  'maxSequenceLength',
  'max_seq_len',
  'maxSeqLen',
  'n_ctx',
  'num_ctx',
  'max_input_tokens',
  'maxInputTokens'
]

function toPositiveInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.round(value)
  if (typeof value === 'string') {
    const match = value.trim().match(/\d+/)
    if (!match) return null
    const parsed = Number(match[0])
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null
  }
  return null
}

function extractContextLength(value: unknown, depth = 0): number | null {
  if (!value || depth > 6) return null

  if (Array.isArray(value)) {
    for (const entry of value) {
      const nested = extractContextLength(entry, depth + 1)
      if (nested) return nested
    }
    return null
  }

  if (typeof value !== 'object') return null
  const record = value as Record<string, unknown>

  for (const key of CONTEXT_LENGTH_KEYS) {
    const parsed = toPositiveInteger(record[key])
    if (parsed) return parsed
  }

  for (const [key, entry] of Object.entries(record)) {
    if (/(?:context|ctx)/i.test(key)) {
      const parsed = toPositiveInteger(entry)
      if (parsed) return parsed
    }
  }

  for (const entry of Object.values(record)) {
    const nested = extractContextLength(entry, depth + 1)
    if (nested) return nested
  }

  return null
}

function arrayContains(value: unknown, target: string): boolean {
  return Array.isArray(value) && value.some((entry) => typeof entry === 'string' && entry.toLowerCase() === target)
}

function extractSupportsImages(value: unknown, depth = 0): boolean {
  if (!value || depth > 6) return false
  if (Array.isArray(value)) {
    return value.some((entry) => extractSupportsImages(entry, depth + 1))
  }
  if (typeof value !== 'object') return false

  const record = value as Record<string, unknown>
  if (arrayContains(record.modalities, 'image') || arrayContains(record.capabilities, 'vision')) {
    return true
  }
  return Object.values(record).some((entry) => extractSupportsImages(entry, depth + 1))
}

function extractSupportsTools(value: unknown, depth = 0): boolean | null {
  if (!value || depth > 6) return null
  if (Array.isArray(value)) {
    for (const entry of value) {
      const nested = extractSupportsTools(entry, depth + 1)
      if (nested !== null) return nested
    }
    return null
  }
  if (typeof value !== 'object') return null

  const record = value as Record<string, unknown>
  if (typeof record.supports_tools === 'boolean') return record.supports_tools
  if (typeof record.supportsTools === 'boolean') return record.supportsTools
  if (arrayContains(record.capabilities, 'tools')) return true

  for (const entry of Object.values(record)) {
    const nested = extractSupportsTools(entry, depth + 1)
    if (nested !== null) return nested
  }

  return null
}

function normalizeModelIdentifier(value: string): string {
  return value.trim().toLowerCase().replace(/\\/g, '/').split('/').pop() || value.trim().toLowerCase()
}

function selectMatchingModelEntry(payload: unknown, model: string): unknown {
  if (!payload) return null
  const normalizedTarget = normalizeModelIdentifier(model)

  const entries = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown[] }).data)
      ? (payload as { data?: unknown[] }).data || []
      : Array.isArray((payload as { models?: unknown[] }).models)
        ? (payload as { models?: unknown[] }).models || []
        : []

  if (entries.length === 0) return payload

  return entries.find((entry) => {
    if (!entry || typeof entry !== 'object') return false
    const record = entry as Record<string, unknown>
    const candidate = [record.id, record.name, record.model, record.slug]
      .find((value): value is string => typeof value === 'string' && value.trim().length > 0)
    return candidate ? normalizeModelIdentifier(candidate) === normalizedTarget : false
  }) || entries[0]
}

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown | null> {
  try {
    const response = await fetch(url, { signal })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

function emitCompletedToolCalls(
  pendingToolCalls: Map<number, StreamedToolCall>,
  onToolCalls?: (calls: { name: string; arguments: Record<string, unknown> }[]) => void,
  finalize = false
): boolean {
  if (!onToolCalls || pendingToolCalls.size === 0) return false

  const calls = [...pendingToolCalls.entries()]
    .sort(([left], [right]) => left - right)
    .map(([, entry]) => {
      if (!entry.name) return null
      try {
        const parsed = entry.argumentsText ? JSON.parse(entry.argumentsText) : {}
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
        return { name: entry.name, arguments: parsed as Record<string, unknown> }
      } catch {
        return finalize ? null : '__incomplete__'
      }
    })

  if (calls.includes('__incomplete__')) return false

  const finalizedCalls = calls.filter((entry): entry is { name: string; arguments: Record<string, unknown> } => !!entry && entry !== '__incomplete__')
  if (finalizedCalls.length === 0) return false

  onToolCalls(finalizedCalls)
  pendingToolCalls.clear()
  return true
}

export function getDefaultUrl(provider: 'ollama' | 'lmstudio'): string {
  return DEFAULT_URLS[provider]
}

export async function checkProvider(baseUrl: string): Promise<'ollama' | 'lmstudio' | null> {
  const url = baseUrl.replace(/\/+$/, '')
  try {
    // Try Ollama
    const ollamaRes = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(4000) })
    if (ollamaRes.ok) return 'ollama'
  } catch { /* ignore */ }

  try {
    // Try LM Studio (OpenAI-compatible)
    const lmRes = await fetch(`${url}/v1/models`, { signal: AbortSignal.timeout(4000) })
    if (lmRes.ok) return 'lmstudio'
  } catch { /* ignore */ }

  return null
}

export async function fetchModels(baseUrl: string, provider: 'ollama' | 'lmstudio'): Promise<ModelInfo[]> {
  const url = baseUrl.replace(/\/+$/, '')
  try {
    if (provider === 'ollama') {
      const res = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) return []
      const data = await res.json()
      return (data.models || []).map((m: { name: string; size?: number; modified_at?: string }) => ({
        name: m.name,
        size: m.size ? `${(m.size / 1e9).toFixed(1)}GB` : undefined,
        modified: m.modified_at
      }))
    } else {
      const res = await fetch(`${url}/v1/models`, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) return []
      const data = await res.json()
      return (data.data || []).map((m: { id: string }) => ({
        name: m.id
      }))
    }
  } catch {
    return []
  }
}

/**
 * Detect all capabilities for a model in one call.
 * Returns { supportsTools, supportsImages, contextLength }
 */
export async function fetchModelCapabilities(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string
) : Promise<ModelCapabilities> {
  if (!model) return { supportsTools: false, supportsImages: false, contextLength: null }
  const url = baseUrl.replace(/\/+$/, '')

  if (provider === 'ollama') {
    try {
      const res = await fetch(`${url}/api/show`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model }),
        signal: AbortSignal.timeout(6000)
      })
      if (!res.ok) return { supportsTools: false, supportsImages: false, contextLength: null }
      const data = await res.json()
      const capabilities: string[] = data.capabilities || []
      const supportsTools = capabilities.includes('tools')
      const supportsImages = capabilities.includes('vision') || capabilities.includes('insert')

      const params: string = data.parameters || ''
      const numCtxMatch = params.match(/num_ctx\s+(\d+)/i)
      const contextLength = numCtxMatch ? Number(numCtxMatch[1]) : extractContextLength(data)

      return { supportsTools, supportsImages, contextLength }
    } catch {
      return { supportsTools: false, supportsImages: false, contextLength: null }
    }
  }

  try {
    const signal = AbortSignal.timeout(4000)
    const candidates = await Promise.all([
      fetchJson(`${url}/v1/models/${encodeURIComponent(model)}`, signal),
      fetchJson(`${url}/v1/models`, signal),
      fetchJson(`${url}/api/v0/models`, signal)
    ])

    let supportsTools: boolean | null = null
    let supportsImages = false
    let contextLength: number | null = null

    for (const payload of candidates) {
      if (!payload) continue
      const matchedEntry = selectMatchingModelEntry(payload, model)
      if (supportsTools === null) supportsTools = extractSupportsTools(matchedEntry ?? payload)
      if (!supportsImages) supportsImages = extractSupportsImages(matchedEntry ?? payload)
      if (!contextLength) contextLength = extractContextLength(matchedEntry ?? payload)
    }

    return {
      supportsTools: supportsTools ?? true,
      supportsImages,
      contextLength
    }
  } catch { /* ignore */ }
  return { supportsTools: true, supportsImages: false, contextLength: null }
}

/**
 * Check if a model supports tool/function calling.
 * For Ollama: uses /api/show to check capabilities array.
 * For LM Studio: assumes no native tool support (uses prompt-based).
 */
export async function checkModelToolSupport(baseUrl: string, provider: 'ollama' | 'lmstudio', model: string): Promise<boolean> {
  const caps = await fetchModelCapabilities(baseUrl, provider, model)
  return caps.supportsTools
}

/**
 * Detect the context window size supported by the model.
 * Delegates to fetchModelCapabilities for a single API call.
 */
export async function fetchModelContextWindow(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string
): Promise<number | null> {
  const caps = await fetchModelCapabilities(baseUrl, provider, model)
  return caps.contextLength
}

export async function sendChatMessage(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  messages: { role: string; content: string }[],
  onChunk: (text: string, thinking?: string) => void,
  signal?: AbortSignal,
  options?: { tools?: any[]; onToolCalls?: (calls: { name: string; arguments: Record<string, unknown> }[]) => void; contextWindow?: number }
): Promise<void> {
  const pendingToolCalls = new Map<number, StreamedToolCall>()

  if (provider === 'ollama') {
    const body: Record<string, unknown> = { model, messages, stream: true }
    if (options?.contextWindow) {
      body.options = { num_ctx: options.contextWindow }
    }
    if (options?.tools && options.tools.length > 0) {
      body.tools = options.tools
    }

    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    })

    if (!res.ok) throw new Error(`Ollama error: ${res.status}`)

    const reader = res.body?.getReader()
    if (!reader) throw new Error('No response body')

    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (!line.trim()) continue
        try {
          const json = JSON.parse(line)
          // Handle thinking content (qwen3, deepseek-r1, etc.)
          if (json.message?.thinking) {
            onChunk('', json.message.thinking)
          }
          if (json.message?.content) {
            onChunk(json.message.content)
          }
          // Handle native tool calls from Ollama
          if (json.message?.tool_calls && options?.onToolCalls) {
            const calls = json.message.tool_calls.map((tc: any) => ({
              name: tc.function?.name || '',
              arguments: typeof tc.function?.arguments === 'string'
                ? JSON.parse(tc.function.arguments)
                : (tc.function?.arguments || {})
            }))
            options.onToolCalls(calls)
          }
        } catch { /* skip malformed */ }
      }
    }
  } else {
    // LM Studio (OpenAI-compatible)
    const body: Record<string, unknown> = { model, messages, stream: true }
    if (options?.tools && options.tools.length > 0) {
      body.tools = options.tools
    }

    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    })

    if (!res.ok) throw new Error(`LM Studio error: ${res.status}`)

    const reader = res.body?.getReader()
    if (!reader) throw new Error('No response body')

    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data: ')) continue
        const data = trimmed.slice(6)
        if (data === '[DONE]') {
          emitCompletedToolCalls(pendingToolCalls, options?.onToolCalls, true)
          return
        }
        try {
          const json = JSON.parse(data)
          const delta = json.choices?.[0]?.delta
          if (delta?.content) onChunk(delta.content)
          if (delta?.tool_calls) {
            for (const toolCallDelta of delta.tool_calls as any[]) {
              const index = typeof toolCallDelta.index === 'number' ? toolCallDelta.index : pendingToolCalls.size
              const current = pendingToolCalls.get(index) || { id: toolCallDelta.id, name: '', argumentsText: '' }
              if (toolCallDelta.id) current.id = toolCallDelta.id
              if (toolCallDelta.function?.name) current.name = toolCallDelta.function.name
              if (typeof toolCallDelta.function?.arguments === 'string') {
                current.argumentsText += toolCallDelta.function.arguments
              }
              pendingToolCalls.set(index, current)
            }
          }

          if (json.choices?.[0]?.finish_reason === 'tool_calls') {
            emitCompletedToolCalls(pendingToolCalls, options?.onToolCalls, true)
          }
        } catch { /* skip */ }
      }
    }

    emitCompletedToolCalls(pendingToolCalls, options?.onToolCalls, true)
  }
}

/**
 * Send a non-streaming LLM request and get the full response text.
 * Used for sub-agent tasks like title generation, search queries, summarization.
 */
export async function sendLLMRequest(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  messages: { role: string; content: string }[],
  signal?: AbortSignal
): Promise<string> {
  const url = baseUrl.replace(/\/+$/, '')

  if (provider === 'ollama') {
    const res = await fetch(`${url}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false }),
      signal
    })
    if (!res.ok) throw new Error(`Ollama error: ${res.status}`)
    const data = await res.json()
    return data.message?.content || ''
  } else {
    const res = await fetch(`${url}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false }),
      signal
    })
    if (!res.ok) throw new Error(`LM Studio error: ${res.status}`)
    const data = await res.json()
    return data.choices?.[0]?.message?.content || ''
  }
}

/**
 * Detect the conversation mode (chat | research | coding) from a user message.
 * Makes a fast, single-shot LLM call with a tiny classification prompt.
 * Returns null if the call fails or result is inconclusive.
 */
export async function detectConversationMode(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  userMessage: string
): Promise<'chat' | 'research' | 'coding' | null> {
  const prompt = `Classify the following user request into exactly one of these three modes:
- chat: casual conversation, greetings, general questions, opinions
- research: searching for information, looking something up, asking "what is", "how does", summarizing content
- coding: writing code, creating files, building apps, fixing bugs, running commands, programming tasks

Reply with ONLY one word: chat, research, or coding. No explanation.

User request: "${userMessage.slice(0, 300)}"`

  try {
    const result = await sendLLMRequest(
      baseUrl, provider, model,
      [
        { role: 'system', content: 'You are a classifier. Reply with only one word: chat, research, or coding.' },
        { role: 'user', content: prompt }
      ],
      AbortSignal.timeout(8000)
    )
    const word = result.trim().toLowerCase().replace(/[^a-z]/g, '')
    if (word === 'research' || word === 'coding' || word === 'chat') return word
    return null
  } catch {
    return null
  }
}

/**
 * Generate a short title for a conversation based on the first user message.
 * Runs as a separate LLM request (not part of the chat session).
 */
export async function generateChatTitle(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  userMessage: string,
  language = 'English'
): Promise<string> {
  const prompt = `Generate a very short title (3-6 words, no quotes) for a conversation that starts with this message. Reply ONLY with the title in ${language}, nothing else.\n\nMessage: "${userMessage.slice(0, 200)}"`

  try {
    const title = await sendLLMRequest(baseUrl, provider, model, [
      { role: 'system', content: `You are a title generator. Respond with ONLY a short title in ${language}. No quotes, no extra text.` },
      { role: 'user', content: prompt }
    ], AbortSignal.timeout(15000))
    return title.replace(/^["']+|["']+$/g, '').trim().slice(0, 60) || 'New Chat'
  } catch {
    return 'New Chat'
  }
}
