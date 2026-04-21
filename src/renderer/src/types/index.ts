export type AppScreen = 'splash' | 'setup' | 'chat'

export type Provider = 'ollama' | 'lmstudio'

export interface ProviderConfig {
  provider: Provider
  baseUrl: string
  model: string
  supportsTools?: boolean
  supportsImages?: boolean
  contextWindow?: number
  detectedContextWindow?: number
}

export interface FileAttachment {
  id: string
  name: string
  type: string
  size: number
  dataUrl?: string
  content?: string
  savedPath?: string
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  thinking?: string
  thinkingDuration?: number
  timestamp: number
  isStreaming?: boolean
  attachments?: FileAttachment[]
  error?: ChatError
  /** Sub-agent that produced this message */
  subAgentId?: string
  executionTrace?: AgentExecutionTrace
}

export interface ChatError {
  type: 'api_error' | 'token_limit' | 'network' | 'timeout' | 'aborted' | 'unknown'
  message: string
  retryable: boolean
}

export interface Conversation {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
  workspacePath?: string
  /** Compact summaries for freed context */
  compactSummaries?: string[]
}

export interface ModelInfo {
  name: string
  size?: string
  modified?: string
  supportsTools?: boolean
  supportsImages?: boolean
  contextLength?: number
}

export interface BrowserTab {
  id: string
  url: string
  title: string
}

// ─── Plan / Todo ───────────────────────────────────────────────

export type TodoStatus = 'pending' | 'in-progress' | 'done' | 'error' | 'skipped'

export interface FailedAttempt {
  approach: string
  error: string
  lesson: string
  timestamp: number
}

export interface PlanItem {
  id: string
  title: string
  status: TodoStatus
  /** Nested sub-plans (unlimited depth) */
  children: PlanItem[]
  parallel?: boolean
  dependsOn?: string[]
  failedAttempts: FailedAttempt[]
  statusMessage?: string
  createdAt: number
}

export interface Plan {
  id: string
  title: string
  items: PlanItem[]
  createdAt: number
  conversationId: string
  revision?: number
  revisionReason?: string
  completed?: boolean
}

// Keep legacy aliases for backward compat during migration
export type SubTodo = PlanItem
export type TodoItem = PlanItem
export type TodoPlan = Plan

// ─── Workspace permissions ─────────────────────────────────────

export type ExecutionMode = 'auto' | 'ask'

export interface WorkspacePermissions {
  read: boolean
  write: boolean
  edit: boolean
  delete: boolean
}

export const DEFAULT_WORKSPACE_PERMISSIONS: WorkspacePermissions = {
  read: true,
  write: false,
  edit: false,
  delete: false
}

// ─── Memory ────────────────────────────────────────────────────

export interface MemoryEntry {
  id: string
  key: string
  value: string
  conversationId: string
  createdAt: number
  scope: 'global' | 'conversation'
}

// ─── Sub-Agent System ──────────────────────────────────────────

/**
 * Sub-agent types:
 * - system: runs automatically (ConversationName, Analytic)
 * - llm: exposed as a tool the LLM can invoke
 */
export type SubAgentCategory = 'system' | 'llm'

export type SubAgentType =
  | 'analytic'
  | 'analytic_plan'
  | 'conversation_name'
  | 'plan'
  | 'search_message'
  | 'compact'
  | 'memory'
  | 'history'
  | 'summary'
  | 'summary_web'
  | 'browser'
  | 'research'
  | 'exec'
  | 'file'
  | 'workspace'
  | 'folder'

export interface SubAgentDefinition {
  type: SubAgentType
  category: SubAgentCategory
  label: string
  description: string
  /** Which MCP tools this sub-agent has access to */
  allowedTools: string[]
  /** System prompt specific to this sub-agent */
  systemPrompt: string
}

export interface SubAgentTask {
  id: string
  parentStepId?: string
  type: SubAgentType
  label: string
  status: 'running' | 'done' | 'error'
  /** Tool calls executed inside this sub-agent */
  toolSteps: SubAgentToolStep[]
  thinking?: string
  result?: string
  timestamp: number
  duration?: number
  collapsed?: boolean
}

export interface SubAgentToolStep {
  id: string
  toolName: string
  label: string
  status: 'running' | 'done' | 'error'
  detail?: string
  timestamp: number
}

// ─── Agent / Tool calls ────────────────────────────────────────

export interface ToolCall {
  id: string
  name: string
  arguments: Record<string, unknown>
}

export interface ToolResult {
  toolCallId: string
  name: string
  result: string
  success: boolean
}

export type ToolApprovalStatus = 'pending' | 'approved' | 'denied'

export interface PendingToolApproval {
  toolCall: ToolCall
  status: ToolApprovalStatus
}

// ─── Agent step tracking ───────────────────────────────────────

export interface AgentStep {
  id: string
  type: 'tool' | 'thinking' | 'planning' | 'browser' | 'terminal' | 'search' | 'subagent'
  label: string
  status: 'running' | 'done' | 'error'
  timestamp: number
  detail?: string
  subAgentTask?: SubAgentTask
  collapsed?: boolean
  surface?: 'chat' | 'hidden'
}

export interface AgentExecutionTrace {
  id: string
  label: string
  status: 'running' | 'done' | 'error'
  startedAt: number
  completedAt?: number
  autoMode?: boolean
  summary?: string
  contextUsage?: ContextUsage
  steps: AgentStep[]
}

// ─── Queued message ────────────────────────────────────────────

export interface QueuedMessage {
  id: string
  content: string
  attachments?: FileAttachment[]
  timestamp: number
}

// ─── Tool configuration ────────────────────────────────────────

export interface ToolConfig {
  name: string
  label: string
  category: 'file' | 'folder' | 'terminal' | 'git' | 'browser' | 'memory' | 'planning' | 'search' | 'agent'
  enabled: boolean
  description: string
}

// ─── Terminal output ───────────────────────────────────────────

export interface TerminalEntry {
  id: string
  command: string
  output: string
  timestamp: number
  exitCode?: number
}

// ─── Context usage ─────────────────────────────────────────────

export interface ContextUsage {
  usedTokens: number
  totalTokens: number
  percent: number
  isNearLimit: boolean
}
