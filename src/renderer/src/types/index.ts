export type AppScreen = 'splash' | 'setup' | 'chat'

export type Provider = 'ollama' | 'lmstudio'

export interface ProviderConfig {
  provider: Provider
  baseUrl: string
  model: string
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
}

export interface ModelInfo {
  name: string
  size?: string
  modified?: string
}

export interface BrowserTab {
  id: string
  url: string
  title: string
}

// Todo / Plan
export type TodoStatus = 'pending' | 'in-progress' | 'done' | 'error'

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
  createdAt: number
}

export interface TodoPlan {
  id: string
  title: string
  items: TodoItem[]
  createdAt: number
  conversationId: string
}

// Workspace permissions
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
}

