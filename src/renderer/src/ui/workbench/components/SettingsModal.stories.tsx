import type { Meta } from '@storybook/react'
import { SettingsModal } from './SettingsModal'

const meta: Meta = {
  title: 'Organisms/SettingsModal',
  component: SettingsModal,
  parameters: { layout: 'centered' },
  args: { settings: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama' as any, baseUrl: 'http://localhost:11434', modelId: '' } }, capability: null, models: [], onClose: () => {}, onSave: (s) => console.log('save', s) }
}

export default meta

const capability = { provider: 'ollama', modelId: 'qwen3:8b', displayName: 'Qwen3 8B', maxContextTokens: 131072, recommendedWorkingContextTokens: 96000, supportsStreaming: true, supportsToolUse: true, supportsParallelToolCalls: false, supportsVision: false, supportsNativeFileAttachments: false, supportedAttachmentTypes: [], supportsImageInput: false, supportsPdfInput: false, supportsTextFileInput: true, supportsCodeFileInput: true, supportsAudioInput: false, supportsReasoningMode: false, supportsJsonSchemaOutput: true, supportsSystemPrompt: true, supportsMultiAgentMode: true, supportsLongRunningTasks: true, supportsFolderIngestionNative: false, costTier: 'low' as any, latencyTier: 'fast' as any, status: 'recommended' as any }

const models = [
  { name: 'qwen3:8b', capability },
  { name: 'llama3.1:8b', capability: null },
  { name: 'mistral:7b', capability: { ...capability, modelId: 'mistral:7b', displayName: 'Mistral 7B', status: 'limited' as any } }
]

export const Ollama = {
  args: { settings: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama', baseUrl: 'http://localhost:11434', modelId: '' } }, capability: null, models, onClose: () => {}, onSave: (s) => console.log('save', s) }
}

export const LMStudio = {
  args: { settings: { language: 'vi' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'lmstudio', baseUrl: 'http://localhost:1234', modelId: '' } }, capability: null, models, onClose: () => {}, onSave: (s) => console.log('save', s) }
}

export const WithCapability = {
  args: { settings: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama', baseUrl: 'http://localhost:11434', modelId: 'qwen3:8b' } }, capability, models, onClose: () => {}, onSave: (s) => console.log('save', s) }
}
