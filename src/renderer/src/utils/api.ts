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

export async function sendChatMessage(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  messages: { role: string; content: string }[],
  onChunk: (text: string, thinking?: string) => void,
  signal?: AbortSignal
): Promise<void> {
  if (provider === 'ollama') {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: true }),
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
          if (json.message?.content) {
            onChunk(json.message.content)
          }
        } catch { /* skip malformed */ }
      }
    }
  } else {
    // LM Studio (OpenAI-compatible)
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: true }),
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
          const delta = json.choices?.[0]?.delta?.content
          if (delta) onChunk(delta)
        } catch { /* skip */ }
      }
    }
  }
}
