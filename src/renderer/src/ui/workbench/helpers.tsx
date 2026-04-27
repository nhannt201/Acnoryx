import { Bot, BrainCircuit, FolderPlus, Globe, ShieldCheck, Waypoints } from 'lucide-react'
import type { AppSettings, HistoryMessageRecord, ModelCapability, StreamStep } from '@shared/contracts'
import { tLang } from '@/core/localize'

export function statusLabel(language: AppSettings['language'], status: StreamStep['status']): string {
  return tLang(language, 'status.' + status)
}

export function stepIcon(step: StreamStep) {
  if (step.workerId === 'human') return <Bot size={14} />
  if (step.workerId.includes('profile')) return <BrainCircuit size={14} />
  if (step.workerId.includes('browser')) return <Globe size={14} />
  if (step.workerId.includes('file')) return <FolderPlus size={14} />
  if (step.workerId.includes('verification')) return <ShieldCheck size={14} />
  return <Waypoints size={14} />
}

export function capabilityLabel(capability: ModelCapability | null, language: AppSettings['language'] = 'en'): string {
  if (!capability) return tLang(language, 'settings.ui.capabilityStatus.unsupported')
  if (capability.status === 'recommended') return tLang(language, 'settings.ui.capabilityStatus.supported')
  if (capability.status === 'limited') return tLang(language, 'settings.ui.capabilityStatus.experimental')
  return tLang(language, 'settings.ui.capabilityStatus.unsupported')
}

export function providerLabel(provider: AppSettings['modelSelection']['provider'], language: AppSettings['language'] = 'en'): string {
  if (provider === 'ollama') return tLang(language, 'providers.ollama', 'Ollama')
  return tLang(language, 'providers.lmstudio', 'LM Studio')
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function createMessage(
  role: 'user' | 'assistant' | 'system',
  content: string,
  language: AppSettings['language'],
  relatedRunId?: string
): HistoryMessageRecord {
  return {
    id: crypto.randomUUID(),
    role,
    timestamp: new Date().toISOString(),
    content,
    attachments: [],
    language,
    relatedRunId
  }
}

export function extractFirstUrl(text: string): string | null {
  return text.match(/https?:\/\/[^\s]+/i)?.[0] || null
}

export function normalizeRequestTitle(input: string): string {
  return input.trim().replace(/\s+/g, ' ').slice(0, 64) || 'Autopilot Session'
}
