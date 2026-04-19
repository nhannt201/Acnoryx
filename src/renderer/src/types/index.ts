export type AppScreen = 'splash' | 'setup' | 'chat'

export type Provider = 'ollama' | 'lmstudio'

export interface ProviderConfig {
  provider: Provider
  baseUrl: string
  model: string
  supportsTools?: boolean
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
  type?: ConversationType
  workspacePath?: string
}

export interface ModelInfo {
  name: string
  size?: string
  modified?: string
  supportsTools?: boolean
}

export interface BrowserTab {
  id: string
  url: string
  title: string
}

// Todo / Plan
export type TodoStatus = 'pending' | 'in-progress' | 'done' | 'error' | 'skipped'

export interface FailedAttempt {
  approach: string
  error: string
  lesson: string
  timestamp: number
}

export interface SubTodo {
  id: string
  title: string
  status: TodoStatus
}

export interface TodoItem {
  id: string
  title: string
  status: TodoStatus
  subTodos: SubTodo[]
  parallel?: boolean
  dependsOn?: number[]
  failedAttempts: FailedAttempt[]
  statusMessage?: string
  createdAt: number
}

export interface TodoPlan {
  id: string
  title: string
  items: TodoItem[]
  createdAt: number
  conversationId: string
  revision?: number
  revisionReason?: string
}

// Workspace permissions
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

// Memory management
export interface MemoryEntry {
  id: string
  key: string
  value: string
  conversationId: string
  createdAt: number
  scope: 'global' | 'conversation'
}

// Sub-agent tracking
export interface SubAgentTask {
  id: string
  parentStepId: string
  type: 'search' | 'summarize' | 'browse' | 'analyze'
  label: string
  status: 'running' | 'done' | 'error'
  thinking?: string
  result?: string
  timestamp: number
}

// Agent / Tool calls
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

// Conversation classification
export type ConversationType = 'chat' | 'research' | 'coding'

// Agent step tracking (what the agent is doing)
export interface AgentStep {
  id: string
  type: 'tool' | 'thinking' | 'planning' | 'browser' | 'terminal' | 'search' | 'subagent'
  label: string
  status: 'running' | 'done' | 'error'
  timestamp: number
  detail?: string
  subTasks?: SubAgentTask[]
  collapsed?: boolean
}

// Queued message (sent while agent is running)
export interface QueuedMessage {
  id: string
  content: string
  attachments?: FileAttachment[]
  timestamp: number
}

// Tool configuration (user can enable/disable tools)
export interface ToolConfig {
  name: string
  label: string
  category: 'file' | 'terminal' | 'git' | 'browser' | 'memory' | 'planning' | 'search'
  enabled: boolean
  description: string
}

// Terminal output tracking
export interface TerminalEntry {
  id: string
  command: string
  output: string
  timestamp: number
  exitCode?: number
}
