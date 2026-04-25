import type { Meta } from '@storybook/react'
import { OverviewPanel } from './OverviewPanel'

const meta: Meta = {
  title: 'Organisms/OverviewPanel',
  component: OverviewPanel,
  parameters: { layout: 'centered' },
  args: { language: 'en' as any }
}

export default meta

const session = {
  summary: { id: 's-1', title: 'Test session', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), language: 'en' as any, state: 'active' as any, rootPath: '/workspace' },
  settingsSnapshot: { language: 'en' as any, autopilotDefault: true, fullAccessDefault: true, compactUi: false, browserAutoAttach: true, browserFullPageScreenshot: false, browserConsoleCapture: false, browserNetworkCapture: false, sessionRetentionDays: 30, memorySummarizationPolicy: 'balanced' as any, terminalLineLimit: 100, profileDisplayNames: {} as any, modelSelection: { provider: 'ollama' as any, baseUrl: '', modelId: '' } },
  history: [], todos: [], attachments: [], folderImports: []
}

const caseState = {
  id: 'case-1', sessionId: 's-1', title: 'Test case', state: 'completed' as any, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), userRequest: 'Audit MCP servers and verify functionality', consensus: { agreed: 3, total: 4, assessments: [
    { profileId: 'profile-1', displayName: 'Analytical', agreed: true, confidence: 0.88, rationale: 'Solid plan.', risks: [], suggestedAdjustments: [] },
    { profileId: 'profile-2', displayName: 'Pragmatic', agreed: true, confidence: 0.91, rationale: 'Good momentum.', risks: [], suggestedAdjustments: [] },
    { profileId: 'profile-3', displayName: 'Critic', agreed: false, confidence: 0.76, rationale: 'Watch for drift.', risks: ['Plan drift'], suggestedAdjustments: ['Increase verification'] },
    { profileId: 'profile-4', displayName: 'Creative', agreed: true, confidence: 0.84, rationale: 'Alternative paths explored.', risks: [], suggestedAdjustments: [] }
  ] }, workers: [{ id: 'human', label: 'Human', lifecycle: 'completed' as any }, { id: 'capability-guard', label: 'Capability Guard', lifecycle: 'completed' as any }], contextDecision: { modelId: 'qwen3:8b', state: 'standard' as any, estimatedInputTokens: 4500, workingBudgetTokens: 128000, reservedOutputTokens: 8192, reservedToolTokens: 4096, reservedAttachmentTokens: 0, reasons: ['Standard budget for 8B model'] }, contextPack: { mode: 'standard' as any, latestMessageCount: 12, sharedMemoryKeys: [], includedTodoIds: [], includedAttachmentIds: [], includedFolderImportIds: [], notes: [] }
} satisfies any

const capability = { provider: 'ollama', modelId: 'qwen3:8b', displayName: 'Qwen3 8B', maxContextTokens: 131072, recommendedWorkingContextTokens: 96000, supportsStreaming: true, supportsToolUse: true, supportsParallelToolCalls: false, supportsVision: false, supportsNativeFileAttachments: false, supportedAttachmentTypes: [], supportsImageInput: false, supportsPdfInput: false, supportsTextFileInput: true, supportsCodeFileInput: true, supportsAudioInput: false, supportsReasoningMode: false, supportsJsonSchemaOutput: true, supportsSystemPrompt: true, supportsMultiAgentMode: true, supportsLongRunningTasks: true, supportsFolderIngestionNative: false, costTier: 'low' as any, latencyTier: 'fast' as any, status: 'recommended' as any }

export const CompletedCase = {
  args: { session, caseState, capability, language: 'en' as any }
}

export const NoSession = {
  args: { session: null, caseState: null, capability: null, language: 'en' as any }
}
