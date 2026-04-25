import type {
  AttachmentDeliveryStrategy,
  AttachmentKind,
  ContextBudgetDecision,
  ModelCapability,
  ModelCapabilityStatus,
  ModelValidationResult
} from './contracts'

const DEFAULT_SUPPORTED_ATTACHMENTS: AttachmentKind[] = ['plain_text', 'markdown', 'structured_text', 'code', 'csv']

export const BUILTIN_MODEL_CAPABILITIES: ModelCapability[] = [
  {
    provider: 'builtin',
    modelId: 'generic-small',
    displayName: 'Generic Small Model',
    maxContextTokens: 8192,
    recommendedWorkingContextTokens: 4096,
    supportsStreaming: true,
    supportsToolUse: true,
    supportsParallelToolCalls: false,
    supportsVision: false,
    supportsNativeFileAttachments: false,
    supportedAttachmentTypes: DEFAULT_SUPPORTED_ATTACHMENTS,
    supportsImageInput: false,
    supportsPdfInput: false,
    supportsTextFileInput: true,
    supportsCodeFileInput: true,
    supportsAudioInput: false,
    supportsReasoningMode: false,
    supportsJsonSchemaOutput: true,
    supportsSystemPrompt: true,
    supportsMultiAgentMode: true,
    supportsLongRunningTasks: true,
    supportsFolderIngestionNative: false,
    costTier: 'low',
    latencyTier: 'fast',
    status: 'limited'
  }
]

function normalizeModelId(modelId: string): string {
  return modelId.trim().toLowerCase()
}

function deriveStatus(maxContextTokens: number): ModelCapabilityStatus {
  if (maxContextTokens < 4096) return 'unsupported'
  if (maxContextTokens <= 8192) return 'limited'
  return 'recommended'
}

export function createCapabilityFromRuntime(input: {
  provider: string
  modelId: string
  displayName?: string
  maxContextTokens?: number | null
  supportsTools?: boolean
  supportsVision?: boolean
}): ModelCapability {
  const maxContextTokens = Math.max(0, input.maxContextTokens || 0)
  const status = deriveStatus(maxContextTokens)
  const supportsVision = Boolean(input.supportsVision)
  return {
    provider: input.provider,
    modelId: normalizeModelId(input.modelId),
    displayName: input.displayName || input.modelId,
    maxContextTokens,
    recommendedWorkingContextTokens: Math.max(2048, Math.floor(maxContextTokens * 0.55)),
    supportsStreaming: true,
    supportsToolUse: input.supportsTools ?? true,
    supportsParallelToolCalls: maxContextTokens >= 16000,
    supportsVision,
    supportsNativeFileAttachments: supportsVision,
    supportedAttachmentTypes: supportsVision
      ? [...DEFAULT_SUPPORTED_ATTACHMENTS, 'image', 'pdf']
      : DEFAULT_SUPPORTED_ATTACHMENTS,
    supportsImageInput: supportsVision,
    supportsPdfInput: supportsVision,
    supportsTextFileInput: true,
    supportsCodeFileInput: true,
    supportsAudioInput: false,
    supportsReasoningMode: maxContextTokens >= 16000,
    supportsJsonSchemaOutput: true,
    supportsSystemPrompt: true,
    supportsMultiAgentMode: true,
    supportsLongRunningTasks: true,
    supportsFolderIngestionNative: false,
    costTier: 'medium',
    latencyTier: maxContextTokens >= 16000 ? 'balanced' : 'fast',
    status
  }
}

export function getCapabilityFromRegistry(
  registry: ModelCapability[],
  provider: string,
  modelId: string
): ModelCapability | null {
  const normalized = normalizeModelId(modelId)
  return registry.find((entry) => entry.provider === provider && normalizeModelId(entry.modelId) === normalized) || null
}

export function validateModelCapability(capability: ModelCapability): ModelValidationResult {
  const warnings: string[] = []
  const errors: string[] = []

  if (capability.maxContextTokens < 4096) {
    errors.push('Model context window is below 4096 tokens and is not supported for the autopilot architecture.')
  }

  if (!capability.supportsToolUse) {
    warnings.push('Model does not provide strong tool use. Tool routing will fall back to smaller, explicit steps.')
  }

  if (capability.status === 'limited') {
    warnings.push('Small-model constrained mode is enabled. Context packing will stay aggressively compact.')
  }

  return {
    valid: errors.length === 0,
    status: capability.status,
    constrainedMode: capability.status === 'limited',
    warnings,
    errors
  }
}

export function estimateContextBudget(input: {
  capability: ModelCapability
  messageChars: number
  attachmentTokens: number
  extraTokens?: number
}): ContextBudgetDecision {
  const workingBudgetTokens = Math.max(2048, input.capability.recommendedWorkingContextTokens)
  const reservedOutputTokens = Math.max(512, Math.floor(workingBudgetTokens * 0.18))
  const reservedToolTokens = Math.max(512, Math.floor(workingBudgetTokens * 0.16))
  const reservedAttachmentTokens = Math.max(256, Math.floor(workingBudgetTokens * 0.12))
  const estimatedInputTokens = Math.ceil(input.messageChars / 4) + input.attachmentTokens + (input.extraTokens || 0)
  const usableBudget = workingBudgetTokens - reservedOutputTokens - reservedToolTokens
  let state: ContextBudgetDecision['state'] = 'valid'
  const reasons: string[] = []

  if (estimatedInputTokens > workingBudgetTokens) {
    state = 'blocked_due_to_context'
    reasons.push('Estimated context exceeds the model working budget.')
  } else if (estimatedInputTokens > usableBudget) {
    state = estimatedInputTokens > usableBudget + 800 ? 'truncated_safely' : 'compressed'
    reasons.push('History and attachment payloads need compression before execution.')
  } else if (input.capability.status === 'limited') {
    state = 'compressed'
    reasons.push('Limited model mode keeps packs compressed by default.')
  } else {
    reasons.push('Context pack fits within the current model budget.')
  }

  return {
    modelId: input.capability.modelId,
    state,
    estimatedInputTokens,
    workingBudgetTokens,
    reservedOutputTokens,
    reservedToolTokens,
    reservedAttachmentTokens,
    reasons
  }
}

export function chooseAttachmentStrategy(
  capability: ModelCapability,
  kind: AttachmentKind,
  size: number
): AttachmentDeliveryStrategy {
  if (kind === 'folder') return 'indexed'
  if (size > 20 * 1024 * 1024) return 'reject'
  if (capability.supportsNativeFileAttachments && capability.supportedAttachmentTypes.includes(kind)) {
    return 'direct'
  }
  if (['plain_text', 'markdown', 'structured_text', 'code', 'csv', 'pdf', 'image', 'office', 'archive'].includes(kind)) {
    return 'preprocess'
  }
  return 'reject'
}
