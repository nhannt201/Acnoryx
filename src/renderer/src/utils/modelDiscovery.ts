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

export function getDefaultUrl(provider: 'ollama' | 'lmstudio'): string {
  return DEFAULT_URLS[provider]
}

export async function checkProvider(baseUrl: string): Promise<'ollama' | 'lmstudio' | null> {
  const url = baseUrl.replace(/\/+$/, '')
  try {
    const ollamaRes = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(4000) })
    if (ollamaRes.ok) return 'ollama'
  } catch { /* ignore */ }

  try {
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

export async function fetchModelCapabilities(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string
): Promise<ModelCapabilities> {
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

export async function checkModelToolSupport(baseUrl: string, provider: 'ollama' | 'lmstudio', model: string): Promise<boolean> {
  const caps = await fetchModelCapabilities(baseUrl, provider, model)
  return caps.supportsTools
}

export async function fetchModelContextWindow(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string
): Promise<number | null> {
  const caps = await fetchModelCapabilities(baseUrl, provider, model)
  return caps.contextLength
}
