export type AppLanguage = 'en' | 'vi'

export type CaseState =
  | 'idle'
  | 'deliberating'
  | 'planning'
  | 'executing'
  | 'verifying'
  | 'summarizing'
  | 'blocked'
  | 'stopped'
  | 'completed'

export type StepStatus = 'running' | 'done' | 'failed' | 'retrying' | 'pending'

export type TodoStatus = 'pending' | 'in_progress' | 'blocked' | 'done' | 'failed' | 'skipped'

export type WorkerLifecycle =
  | 'created'
  | 'idle'
  | 'assigned'
  | 'running'
  | 'waiting'
  | 'blocked'
  | 'completed'
  | 'failed'
  | 'retired'

export type ModelCapabilityStatus = 'recommended' | 'limited' | 'unsupported'

export type ContextBudgetState = 'valid' | 'compressed' | 'truncated_safely' | 'blocked_due_to_context'

export type AttachmentKind =
  | 'plain_text'
  | 'markdown'
  | 'structured_text'
  | 'code'
  | 'pdf'
  | 'image'
  | 'csv'
  | 'office'
  | 'archive'
  | 'audio'
  | 'video'
  | 'folder'
  | 'binary'

export type AttachmentDeliveryStrategy = 'direct' | 'preprocess' | 'indexed' | 'reject'

export type ImportSourceType = 'upload' | 'folder' | 'drag-drop' | 'system-generated'

export type ToolLayer = 'primitive' | 'composite' | 'orchestration'

export type ToolFailureClass =
  | 'invalid_input'
  | 'permission_denied'
  | 'unsupported_by_model'
  | 'unsupported_by_tool'
  | 'timeout'
  | 'environment_error'
  | 'partial_success'
  | 'verification_failed'
  | 'context_budget_exceeded'

export type MainProfileId = 'profile-1' | 'profile-2' | 'profile-3' | 'profile-4'

export type WorkerRole =
  | 'human'
  | MainProfileId
  | 'consensus-manager'
  | 'capability-guard'
  | 'planner'
  | 'decomposer'
  | 'tool-router'
  | 'browser-agent'
  | 'file-agent'
  | 'code-agent'
  | 'verification-agent'
  | 'summarizer-agent'
  | 'memory-agent'
  | 'attachment-intake-agent'
  | 'preprocessing-agent'
  | 'indexing-agent'
  | 'retrieval-agent'
  | 'workspace-sync-agent'
  | 'patch-planning-agent'
  | 'execution-monitor-agent'
  | 'failure-analysis-agent'
  | 'prompt-compression-agent'
  | 'schema-enforcer-agent'
  | 'step-normalizer-agent'
  | 'evidence-collector-agent'
  | 'conflict-resolver-agent'

export interface ModelCapability {
  provider: string
  modelId: string
  displayName: string
  maxContextTokens: number
  recommendedWorkingContextTokens: number
  supportsStreaming: boolean
  supportsToolUse: boolean
  supportsParallelToolCalls: boolean
  supportsVision: boolean
  supportsNativeFileAttachments: boolean
  supportedAttachmentTypes: AttachmentKind[]
  supportsImageInput: boolean
  supportsPdfInput: boolean
  supportsTextFileInput: boolean
  supportsCodeFileInput: boolean
  supportsAudioInput: boolean
  supportsReasoningMode: boolean
  supportsJsonSchemaOutput: boolean
  supportsSystemPrompt: boolean
  supportsMultiAgentMode: boolean
  supportsLongRunningTasks: boolean
  supportsFolderIngestionNative: boolean
  costTier: 'low' | 'medium' | 'high'
  latencyTier: 'fast' | 'balanced' | 'slow'
  status: ModelCapabilityStatus
}

export interface ModelValidationResult {
  valid: boolean
  status: ModelCapabilityStatus
  constrainedMode: boolean
  warnings: string[]
  errors: string[]
}

export interface ContextBudgetDecision {
  modelId: string
  state: ContextBudgetState
  estimatedInputTokens: number
  workingBudgetTokens: number
  reservedOutputTokens: number
  reservedToolTokens: number
  reservedAttachmentTokens: number
  reasons: string[]
}

export interface ToolMetadata {
  id: string
  name: string
  layer: ToolLayer
  description: string
  inputSchema: Record<string, unknown>
  outputSchema: Record<string, unknown>
  permissions: string[]
  safeDefaultMode: boolean
  uiIcon: string
}

export interface ToolResultEnvelope {
  toolName: string
  status: 'success' | 'failed' | 'partial_success'
  summary: string
  structuredOutput?: Record<string, unknown>
  artifacts: string[]
  warnings: string[]
  errors: string[]
  nextRecommendedAction?: string
  failureClass?: ToolFailureClass
}

export interface DelegationRequest {
  id: string
  requesterAgentId: WorkerRole
  requestedAgentType: WorkerRole
  reason: string
  expectedInput: string
  expectedOutput: string
  estimatedValue: 'low' | 'medium' | 'high'
  estimatedCost: 'low' | 'medium' | 'high'
  urgency: 'low' | 'medium' | 'high'
  canExistingAgentHandleIt: boolean
  status: 'proposed' | 'approved' | 'denied' | 'merged'
  createdAt: string
}

export interface ContextPackSummary {
  mode: 'small_model' | 'standard'
  latestMessageCount: number
  sharedMemoryKeys: string[]
  includedTodoIds: string[]
  includedAttachmentIds: string[]
  includedFolderImportIds: string[]
  notes: string[]
}

export interface ProfileDefinition {
  id: MainProfileId
  defaultLabel: string
  style: string
  promptSummary: string
}

export interface ProfileAssessment {
  profileId: MainProfileId
  displayName: string
  agreed: boolean
  confidence: number
  rationale: string
  risks: string[]
  suggestedAdjustments: string[]
}

export interface WorkerStatus {
  id: WorkerRole
  label: string
  lifecycle: WorkerLifecycle
  currentTask?: string
  toolScope: string[]
  updatedAt: string
}

export interface StreamStep {
  id: string
  workerId: WorkerRole
  title: string
  summary: string
  status: StepStatus
  toolId?: string
  detail?: string
  artifacts?: string[]
  createdAt: string
}

export interface PlanItem {
  id: string
  title: string
  purpose: string
  ownerAgent: WorkerRole
  status: TodoStatus
  dependsOn: string[]
  outputLinks: string[]
  lastUpdate: string
}

export interface ExecutionPlan {
  id: string
  title: string
  summary: string
  revision: number
  createdAt: string
  updatedAt: string
  items: PlanItem[]
}

export interface BrowserTabState {
  id: string
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  historyIndex?: number
  historyCount?: number
  previewPath?: string
  lastScreenshotPath?: string
  viewport?: { width: number; height: number }
  updatedAt?: string
}

export interface BrowserHostBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface BrowserPageAttachment {
  title: string
  url: string
  textPreview: string
  htmlPath?: string
  screenshotPath?: string
}

export interface ElementPickRecord {
  id: string
  sessionId: string
  url: string
  selector: string
  xpath?: string
  text: string
  tagName: string
  attributes: Record<string, string>
  boundingBox: { x: number; y: number; width: number; height: number }
  screenshotPath?: string
  createdAt: string
}

export interface AttachmentManifest {
  attachmentId: string
  originalName: string
  originalPath?: string
  importedPath: string
  mimeType: string
  size: number
  checksum: string
  sourceType: ImportSourceType
  ingestionStatus: 'pending' | 'processing' | 'ready' | 'too_large' | 'unsupported'
  preprocessingOutputs: string[]
  modelDeliveryStrategy: AttachmentDeliveryStrategy
  extractedTextPath?: string
  previewPath?: string
  summaryPath?: string
  tokenEstimate: number
  relevanceTags: string[]
  kind: AttachmentKind
}

export interface FolderImportManifest {
  importId: string
  originalPath: string
  workingCopyPath: string
  treePath: string
  manifestPath: string
  sourceManifestPath: string
  projectType: 'code_project' | 'docs_project' | 'mixed_content' | 'media_heavy' | 'dataset' | 'unknown'
  fileCount: number
  ignoredCount: number
  topImportantFiles: string[]
  modelDeliveryStrategy: AttachmentDeliveryStrategy
  createdAt: string
}

export interface HistoryMessageRecord {
  id: string
  role: 'user' | 'assistant' | 'system'
  timestamp: string
  content: string
  attachments: string[]
  language: AppLanguage
  relatedRunId?: string
  meta?: Record<string, unknown>
}

export interface OrchestrationCase {
  id: string
  sessionId: string
  title: string
  state: CaseState
  createdAt: string
  updatedAt: string
  userRequest: string
  consensus: {
    agreed: number
    total: number
    assessments: ProfileAssessment[]
  }
  plan?: ExecutionPlan
  workers: WorkerStatus[]
  delegations?: DelegationRequest[]
  activeRunId?: string
  finalResponse?: string
  contextDecision?: ContextBudgetDecision
  contextPack?: ContextPackSummary
}

export interface SessionSummary {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  language: AppLanguage
  state: CaseState
  rootPath: string
}

export interface SessionRecord {
  summary: SessionSummary
  settingsSnapshot: AppSettings
  history: HistoryMessageRecord[]
  plan?: ExecutionPlan
  todos: PlanItem[]
  caseState?: OrchestrationCase
  attachments: AttachmentManifest[]
  folderImports: FolderImportManifest[]
  browserTabs: BrowserTabState[]
  elementPicks: ElementPickRecord[]
}

export interface AppSettings {
  language: AppLanguage
  autopilotDefault: boolean
  fullAccessDefault: boolean
  compactUi: boolean
  browserAutoAttach: boolean
  browserFullPageScreenshot: boolean
  browserConsoleCapture: boolean
  browserNetworkCapture: boolean
  workspaceRootPath?: string
  sessionRetentionDays: number
  memorySummarizationPolicy: 'light' | 'balanced' | 'aggressive'
  terminalLineLimit: number
  profileDisplayNames: Record<MainProfileId, string>
  modelSelection: {
    provider: 'ollama' | 'lmstudio'
    baseUrl: string
    modelId: string
  }
}

export const MAIN_PROFILE_DEFINITIONS: ProfileDefinition[] = [
  {
    id: 'profile-1',
    defaultLabel: 'Profile A',
    style: 'analytical / structured / conservative',
    promptSummary: 'Validate assumptions, reduce risk, prefer explicit structure and cautious execution.'
  },
  {
    id: 'profile-2',
    defaultLabel: 'Profile B',
    style: 'fast pragmatic / outcome-first',
    promptSummary: 'Optimize for momentum, shortest path to an outcome, and practical tool usage.'
  },
  {
    id: 'profile-3',
    defaultLabel: 'Profile C',
    style: 'skeptical / critic / failure-focused',
    promptSummary: 'Stress test the plan, surface failure modes, and challenge weak assumptions.'
  },
  {
    id: 'profile-4',
    defaultLabel: 'Profile D',
    style: 'creative systems thinker / alternative-path oriented',
    promptSummary: 'Explore alternative strategies, system-level tradeoffs, and better abstractions.'
  }
]

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'vi',
  autopilotDefault: true,
  fullAccessDefault: true,
  compactUi: true,
  browserAutoAttach: true,
  browserFullPageScreenshot: false,
  browserConsoleCapture: true,
  browserNetworkCapture: false,
  sessionRetentionDays: 30,
  memorySummarizationPolicy: 'balanced',
  terminalLineLimit: 400,
  profileDisplayNames: {
    'profile-1': 'Profile A',
    'profile-2': 'Profile B',
    'profile-3': 'Profile C',
    'profile-4': 'Profile D'
  },
  modelSelection: {
    provider: 'ollama',
    baseUrl: 'http://localhost:11434',
    modelId: ''
  }
}
