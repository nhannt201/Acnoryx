type StreamedToolCall = {
  id?: string
  name: string
  argumentsText: string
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
    // LM Studio (OpenAI-compatible) — /v1/chat/completions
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
