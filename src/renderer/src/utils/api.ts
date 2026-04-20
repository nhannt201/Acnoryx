import type { ModelInfo } from '@/types'

const DEFAULT_URLS = {
  ollama: 'http://localhost:11434',
  lmstudio: 'http://localhost:1234'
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
): Promise<{ supportsTools: boolean; supportsImages: boolean; contextLength: number | null }> {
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

      // Detect context length
      const params: string = data.parameters || ''
      const numCtxMatch = params.match(/num_ctx\s+(\d+)/i)
      let contextLength: number | null = null
      if (numCtxMatch) {
        contextLength = parseInt(numCtxMatch[1], 10)
      } else {
        const info = data.model_info || {}
        const ctxLen =
          info['general.context_length'] ??
          info['llama.context_length'] ??
          info['gemma.context_length'] ??
          info['qwen2.context_length'] ??
          info['phi3.context_length'] ??
          null
        if (ctxLen) contextLength = Number(ctxLen)
      }

      return { supportsTools, supportsImages, contextLength }
    } catch {
      return { supportsTools: false, supportsImages: false, contextLength: null }
    }
  }

  // LM Studio: check extended model endpoint
  try {
    const res = await fetch(`${url}/v1/models/${encodeURIComponent(model)}`, {
      signal: AbortSignal.timeout(4000)
    })
    if (res.ok) {
      const data = await res.json()
      return {
        supportsTools: true, // LM Studio generally supports tool calling
        supportsImages: !!(data.modalities?.includes('image') || data.capabilities?.includes('vision')),
        contextLength: data.context_length ? Number(data.context_length) : null
      }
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
        if (data === '[DONE]') return
        try {
          const json = JSON.parse(data)
          const delta = json.choices?.[0]?.delta
          if (delta?.content) onChunk(delta.content)
          // Handle native tool calls from OpenAI-compatible API
          if (delta?.tool_calls && options?.onToolCalls) {
            const calls = delta.tool_calls.map((tc: any) => ({
              name: tc.function?.name || '',
              arguments: typeof tc.function?.arguments === 'string'
                ? JSON.parse(tc.function.arguments)
                : (tc.function?.arguments || {})
            }))
            options.onToolCalls(calls)
          }
        } catch { /* skip */ }
      }
    }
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
