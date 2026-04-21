import { create } from 'zustand'
import type {
  AppScreen,
  ProviderConfig,
  Conversation,
  BrowserTab,
  Plan,
  PlanItem,
  TodoStatus,
  WorkspacePermissions,
  ExecutionMode,
  MemoryEntry,
  ToolConfig,
  TerminalEntry,
  AgentStep,
  QueuedMessage,
  SubAgentTask
} from '@/types'

// Legacy alias
type TodoPlan = Plan

const DEFAULT_PERMISSIONS: WorkspacePermissions = {
  read: true,
  write: false,
  edit: false,
  delete: false
}

interface AppState {
  // Navigation
  screen: AppScreen
  setScreen: (screen: AppScreen) => void

  // Provider
  providerConfig: ProviderConfig
  setProviderConfig: (config: Partial<ProviderConfig>) => void

  // Conversations
  conversations: Conversation[]
  activeConversationId: string | null
  setActiveConversation: (id: string | null) => void
  addConversation: (conv: Conversation) => void
  updateConversation: (id: string, updates: Partial<Conversation>) => void
  deleteConversation: (id: string) => void
  initFirstConversation: () => void

  // Browser
  browserTabs: BrowserTab[]
  activeBrowserTab: string | null
  browserVisible: boolean
  addBrowserTab: (tab: BrowserTab) => void
  upsertBrowserTab: (tab: BrowserTab) => void
  closeBrowserTab: (id: string) => void
  setActiveBrowserTab: (id: string | null) => void
  setBrowserVisible: (visible: boolean) => void
  showBrowserPanel: () => void
  hideBrowserPanel: () => void

  // UI
  settingsOpen: boolean
  setSettingsOpen: (open: boolean) => void
  isStreaming: boolean
  setIsStreaming: (streaming: boolean) => void

  // Todo / Plan
  todoPlans: TodoPlan[]
  activePlanId: string | null
  addTodoPlan: (plan: TodoPlan) => void
  updateTodoPlan: (id: string, updates: Partial<TodoPlan>) => void
  removeTodoPlan: (id: string) => void
  setActivePlan: (id: string | null) => void

  // Workspace permissions
  workspacePermissions: WorkspacePermissions
  setWorkspacePermissions: (perms: Partial<WorkspacePermissions>) => void
  resetWorkspacePermissions: () => void
  workspacePath: string | null
  setWorkspacePath: (path: string | null) => void
  executionMode: ExecutionMode
  setExecutionMode: (mode: ExecutionMode) => void

  // Memory
  memoryEntries: MemoryEntry[]
  addMemoryEntry: (entry: MemoryEntry) => void
  removeMemoryEntry: (id: string) => void
  clearMemory: () => void

  // Tool config
  toolConfigs: ToolConfig[]
  setToolEnabled: (name: string, enabled: boolean) => void
  resetToolConfigs: () => void

  // Right sidebar (browser + terminal)
  rightSidebarVisible: boolean
  setRightSidebarVisible: (visible: boolean) => void
  terminalEntries: TerminalEntry[]
  addTerminalEntry: (entry: TerminalEntry) => void
  clearTerminalEntries: () => void

  // Agent steps (progress indicators)
  agentSteps: AgentStep[]
  addAgentStep: (step: AgentStep) => void
  updateAgentStep: (id: string, updates: Partial<AgentStep>) => void
  clearAgentSteps: () => void

  // Message queue (when agent is running)
  queuedMessages: QueuedMessage[]
  addQueuedMessage: (msg: QueuedMessage) => void
  popQueuedMessage: () => QueuedMessage | undefined
  clearQueuedMessages: () => void

  // Global memory (persists across all conversations)
  globalMemory: MemoryEntry[]
  addGlobalMemory: (entry: MemoryEntry) => void
  removeGlobalMemory: (id: string) => void

  // Sub-agent tasks (for showing sub-agent progress)
  subAgentTasks: SubAgentTask[]
  addSubAgentTask: (task: SubAgentTask) => void
  updateSubAgentTask: (id: string, updates: Partial<SubAgentTask>) => void
  clearSubAgentTasks: () => void

  // Custom root directory (overrides ~/.acnoryx)
  customRootDir: string | null
  setCustomRootDir: (dir: string | null) => void
  resetAppState: () => void
}

const DEFAULT_PROVIDER_CONFIG: ProviderConfig = {
  provider: 'ollama',
  baseUrl: 'http://localhost:11434',
  model: ''
}

const loadConversations = (): Conversation[] => {
  try {
    const data = localStorage.getItem('acnoryx-conversations')
    return data ? JSON.parse(data) : []
  } catch {
    return []
  }
}

const loadProviderConfig = (): ProviderConfig => {
  try {
    const data = localStorage.getItem('acnoryx-provider')
    return data ? JSON.parse(data) : DEFAULT_PROVIDER_CONFIG
  } catch {
    return DEFAULT_PROVIDER_CONFIG
  }
}

const loadGlobalMemory = (): MemoryEntry[] => {
  try {
    const data = localStorage.getItem('acnoryx-global-memory')
    return data ? JSON.parse(data) : []
  } catch {
    return []
  }
}

const loadWorkspacePermissions = (): WorkspacePermissions => {
  try {
    const data = localStorage.getItem('acnoryx-workspace-perms')
    return data ? JSON.parse(data) : DEFAULT_PERMISSIONS
  } catch {
    return DEFAULT_PERMISSIONS
  }
}

const loadMemory = (): MemoryEntry[] => {
  try {
    const data = localStorage.getItem('acnoryx-memory')
    return data ? JSON.parse(data) : []
  } catch {
    return []
  }
}

const DEFAULT_TOOL_CONFIGS: ToolConfig[] = [
  // File operations
  { name: 'read_file', label: 'Read File', category: 'file', enabled: true, description: 'Read file contents' },
  { name: 'read_file_chunk', label: 'Read File Chunk', category: 'file', enabled: true, description: 'Read a bounded line range from large files' },
  { name: 'write_file', label: 'Write File', category: 'file', enabled: true, description: 'Create/overwrite files' },
  { name: 'update_file', label: 'Update File', category: 'file', enabled: true, description: 'Partial file edits' },
  { name: 'delete_file', label: 'Delete File', category: 'file', enabled: true, description: 'Remove files/folders' },
  { name: 'list_directory', label: 'List Directory', category: 'file', enabled: true, description: 'Browse folder contents' },
  { name: 'search_files', label: 'Search Files', category: 'file', enabled: true, description: 'Search content in files' },
  { name: 'copy_file', label: 'Copy File', category: 'file', enabled: true, description: 'Copy files/directories' },
  { name: 'move_file', label: 'Move File', category: 'file', enabled: true, description: 'Move/rename files' },
  { name: 'file_info', label: 'File Info', category: 'file', enabled: true, description: 'Get file metadata' },
  { name: 'inspect_path', label: 'Inspect Path', category: 'file', enabled: true, description: 'Inspect file or directory metadata before reading' },
  { name: 'directory_report', label: 'Directory Report', category: 'file', enabled: true, description: 'Build a markdown tree with depth and extension stats' },
  { name: 'scan_file_windows', label: 'Scan File Windows', category: 'file', enabled: true, description: 'Scan large text files in 10-50 line windows for a target task' },
  { name: 'summarize_file', label: 'Summarize File', category: 'file', enabled: true, description: 'Preview structure before reading large files' },
  { name: 'list_file_history', label: 'List File History', category: 'file', enabled: true, description: 'List safe snapshots for a file' },
  { name: 'restore_file_history', label: 'Restore File Snapshot', category: 'file', enabled: true, description: 'Restore a file from workspace-local history' },
  { name: 'create_directory', label: 'Create Directory', category: 'folder', enabled: true, description: 'Create directories' },
  { name: 'match_files', label: 'Match Files', category: 'file', enabled: true, description: 'Glob pattern matching' },
  { name: 'duplicate_file', label: 'Duplicate File', category: 'file', enabled: true, description: 'Duplicate with _copy suffix' },
  // Terminal
  { name: 'run_command', label: 'Run Command', category: 'terminal', enabled: true, description: 'Execute shell commands' },
  // Git
  { name: 'git_commit', label: 'Git Commit', category: 'git', enabled: true, description: 'Stage and commit changes' },
  { name: 'git_revert', label: 'Git Revert', category: 'git', enabled: true, description: 'Revert to previous state' },
  // Browser
  { name: 'browser_navigate', label: 'Navigate', category: 'browser', enabled: true, description: 'Open URL in browser' },
  { name: 'browser_screenshot', label: 'Screenshot', category: 'browser', enabled: true, description: 'Capture page screenshot' },
  { name: 'browser_click', label: 'Click', category: 'browser', enabled: true, description: 'Click element on page' },
  { name: 'browser_type', label: 'Type', category: 'browser', enabled: true, description: 'Type text into fields' },
  { name: 'browser_extract', label: 'Extract Content', category: 'browser', enabled: true, description: 'Extract text/HTML from page' },
  { name: 'browser_dom', label: 'Get DOM', category: 'browser', enabled: true, description: 'Get rendered DOM source' },
  { name: 'browser_activate_tab', label: 'Activate Tab', category: 'browser', enabled: true, description: 'Switch active browser tab' },
  { name: 'browser_close_tab', label: 'Close Tab', category: 'browser', enabled: true, description: 'Close a browser tab' },
  { name: 'browser_new_tab', label: 'New Tab', category: 'browser', enabled: true, description: 'Open new browser tab' },
  { name: 'browser_crop', label: 'Crop Screenshot', category: 'browser', enabled: true, description: 'Crop region from screenshot' },
  // Memory
  { name: 'save_memory', label: 'Save Memory', category: 'memory', enabled: true, description: 'Store key-value data' },
  { name: 'read_memory', label: 'Read Memory', category: 'memory', enabled: true, description: 'Retrieve stored data' },
  { name: 'save_global_memory', label: 'Save Global Memory', category: 'memory', enabled: true, description: 'Store data across all chats' },
  { name: 'read_global_memory', label: 'Read Global Memory', category: 'memory', enabled: true, description: 'Read app-wide stored data' },
  { name: 'log_attempt', label: 'Log Attempt', category: 'memory', enabled: true, description: 'Record failed approaches' },
  { name: 'search_chat_messages', label: 'Search Messages', category: 'memory', enabled: true, description: 'Search current conversation messages' },
  { name: 'search_chat_history', label: 'Search History', category: 'memory', enabled: true, description: 'Search past conversations' },
  // Web/Search
  { name: 'web_search', label: 'Web Search', category: 'search', enabled: true, description: 'Search the web' },
  { name: 'web_scrape', label: 'Web Scrape', category: 'search', enabled: false, description: 'Raw fetch fallback for static pages only' },
  // Planning
  { name: 'create_plan', label: 'Create Plan', category: 'planning', enabled: true, description: 'Create execution plan' },
  { name: 'update_plan', label: 'Update Plan', category: 'planning', enabled: true, description: 'Update plan title/tasks' },
  { name: 'add_plan_item', label: 'Add Plan Item', category: 'planning', enabled: true, description: 'Add item to plan' },
  { name: 'update_plan_item', label: 'Update Plan Item', category: 'planning', enabled: true, description: 'Update plan item status' },
  { name: 'remove_plan_item', label: 'Remove Plan Item', category: 'planning', enabled: true, description: 'Remove plan item' },
  // Sub-agents
  { name: 'agent_plan', label: 'Plan Agent', category: 'agent', enabled: true, description: 'Plan sub-agent' },
  { name: 'agent_memory', label: 'Memory Agent', category: 'agent', enabled: true, description: 'Memory sub-agent' },
  { name: 'agent_compact', label: 'Compact Agent', category: 'agent', enabled: true, description: 'Compact context sub-agent' },
  { name: 'agent_history', label: 'History Agent', category: 'agent', enabled: true, description: 'History search sub-agent' },
  { name: 'agent_summary', label: 'Summary Agent', category: 'agent', enabled: true, description: 'Summary sub-agent' },
  { name: 'agent_browser', label: 'Browser Agent', category: 'agent', enabled: true, description: 'Browser automation sub-agent' },
  { name: 'agent_exec', label: 'Exec Agent', category: 'agent', enabled: true, description: 'Execution sub-agent' },
  { name: 'agent_file', label: 'File Agent', category: 'agent', enabled: true, description: 'Large-file inspection sub-agent' },
  { name: 'agent_workspace', label: 'Workspace Agent', category: 'agent', enabled: true, description: 'Workspace operations sub-agent' },
  { name: 'agent_search_messages', label: 'Search Agent', category: 'agent', enabled: true, description: 'Search messages sub-agent' },
  { name: 'agent_folder', label: 'Folder Agent', category: 'agent', enabled: true, description: 'Folder operations sub-agent' }
]

const loadToolConfigs = (): ToolConfig[] => {
  try {
    const data = localStorage.getItem('acnoryx-tool-configs')
    if (!data) return DEFAULT_TOOL_CONFIGS
    const saved = JSON.parse(data) as ToolConfig[]
    // Merge with defaults (in case new tools were added)
    return DEFAULT_TOOL_CONFIGS.map((def) => {
      const found = saved.find((s) => s.name === def.name)
      return found ? { ...def, enabled: found.enabled } : def
    })
  } catch {
    return DEFAULT_TOOL_CONFIGS
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  screen: localStorage.getItem('acnoryx-setup-done') ? 'chat' : 'splash',
  setScreen: (screen) => set({ screen }),

  providerConfig: loadProviderConfig(),
  setProviderConfig: (config) => {
    const updated = { ...get().providerConfig, ...config }
    localStorage.setItem('acnoryx-provider', JSON.stringify(updated))
    set({ providerConfig: updated })
  },

  conversations: loadConversations(),
  activeConversationId: null,
  setActiveConversation: (id) => set({ activeConversationId: id }),
  addConversation: (conv) => {
    const convs = [conv, ...get().conversations]
    localStorage.setItem('acnoryx-conversations', JSON.stringify(convs))
    set({ conversations: convs, activeConversationId: conv.id })
    // Write-through to disk (fire-and-forget)
    const root = get().customRootDir
    window.api?.saveConversation?.(conv.id, conv, root).catch(() => {})
  },
  updateConversation: (id, updates) => {
    const convs = get().conversations.map((c) =>
      c.id === id ? { ...c, ...updates } : c
    )
    localStorage.setItem('acnoryx-conversations', JSON.stringify(convs))
    set({ conversations: convs })
    // Write-through to disk (fire-and-forget)
    const updated = convs.find((c) => c.id === id)
    if (updated) {
      const root = get().customRootDir
      window.api?.saveConversation?.(id, updated, root).catch(() => {})
    }
  },
  deleteConversation: (id) => {
    const convs = get().conversations.filter((c) => c.id !== id)
    localStorage.setItem('acnoryx-conversations', JSON.stringify(convs))
    const activeId = get().activeConversationId === id ? null : get().activeConversationId
    set({ conversations: convs, activeConversationId: activeId })
    // Delete from disk (fire-and-forget)
    const root = get().customRootDir
    window.api?.deleteConversationFile?.(id, root).catch(() => {})
  },
  initFirstConversation: () => {
    const state = get()
    if (state.conversations.length === 0 || !state.activeConversationId) {
      const existing = state.conversations.length > 0 ? state.conversations : []
      if (existing.length > 0) {
        set({ activeConversationId: existing[0].id })
      } else {
        const newConv: Conversation = {
          id: crypto.randomUUID(),
          title: 'New chat',
          messages: [],
          createdAt: Date.now(),
          updatedAt: Date.now()
        }
        const convs = [newConv, ...existing]
        localStorage.setItem('acnoryx-conversations', JSON.stringify(convs))
        set({ conversations: convs, activeConversationId: newConv.id })
        const root = get().customRootDir
        window.api?.saveConversation?.(newConv.id, newConv, root).catch(() => {})
      }
    }
  },

  browserTabs: [],
  activeBrowserTab: null,
  browserVisible: false,
  addBrowserTab: (tab) => {
    set({
      browserTabs: [...get().browserTabs, tab],
      activeBrowserTab: tab.id,
      browserVisible: true,
      rightSidebarVisible: true
    })
  },
  upsertBrowserTab: (tab) => {
    const existing = get().browserTabs.find((current) => current.id === tab.id)
    set({
      browserTabs: existing
        ? get().browserTabs.map((current) => current.id === tab.id ? { ...current, ...tab } : current)
        : [...get().browserTabs, tab],
      activeBrowserTab: tab.id,
      browserVisible: true,
      rightSidebarVisible: true
    })
  },
  closeBrowserTab: (id) => {
    const tabs = get().browserTabs.filter((t) => t.id !== id)
    const activeTab = get().activeBrowserTab === id
      ? (tabs.length > 0 ? tabs[0].id : null)
      : get().activeBrowserTab
    const keepSidebarVisible = tabs.length > 0 ? get().rightSidebarVisible : get().terminalEntries.length > 0
    set({
      browserTabs: tabs,
      activeBrowserTab: activeTab,
      browserVisible: tabs.length > 0,
      rightSidebarVisible: keepSidebarVisible
    })
  },
  setActiveBrowserTab: (id) => set({ activeBrowserTab: id }),
  setBrowserVisible: (visible) => set({ browserVisible: visible }),
  showBrowserPanel: () => set({ browserVisible: true, rightSidebarVisible: true }),
  hideBrowserPanel: () => set({
    browserVisible: false,
    rightSidebarVisible: get().terminalEntries.length > 0
  }),

  settingsOpen: false,
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  isStreaming: false,
  setIsStreaming: (streaming) => set({ isStreaming: streaming }),

  // Todo / Plan
  todoPlans: [],
  activePlanId: null,
  addTodoPlan: (plan) => {
    set({ todoPlans: [plan, ...get().todoPlans], activePlanId: plan.id })
  },
  updateTodoPlan: (id, updates) => {
    set({
      todoPlans: get().todoPlans.map((p) => (p.id === id ? { ...p, ...updates } : p))
    })
  },
  removeTodoPlan: (id) => {
    const plans = get().todoPlans.filter((p) => p.id !== id)
    const activeId = get().activePlanId === id ? null : get().activePlanId
    set({ todoPlans: plans, activePlanId: activeId })
  },
  setActivePlan: (id) => set({ activePlanId: id }),

  // Workspace
  workspacePermissions: loadWorkspacePermissions(),
  setWorkspacePermissions: (perms) => {
    const updated = { ...get().workspacePermissions, ...perms }
    localStorage.setItem('acnoryx-workspace-perms', JSON.stringify(updated))
    set({ workspacePermissions: updated })
  },
  resetWorkspacePermissions: () => {
    localStorage.setItem('acnoryx-workspace-perms', JSON.stringify(DEFAULT_PERMISSIONS))
    set({ workspacePermissions: DEFAULT_PERMISSIONS })
  },
  workspacePath: localStorage.getItem('acnoryx-workspace-path'),
  setWorkspacePath: (path) => {
    if (path) localStorage.setItem('acnoryx-workspace-path', path)
    else localStorage.removeItem('acnoryx-workspace-path')
    set({ workspacePath: path })
  },
  executionMode: (localStorage.getItem('acnoryx-exec-mode') as ExecutionMode) || 'ask',
  setExecutionMode: (mode) => {
    localStorage.setItem('acnoryx-exec-mode', mode)
    set({ executionMode: mode })
  },

  // Memory
  memoryEntries: loadMemory(),
  addMemoryEntry: (entry) => {
    const entries = [...get().memoryEntries, entry]
    localStorage.setItem('acnoryx-memory', JSON.stringify(entries))
    set({ memoryEntries: entries })
  },
  removeMemoryEntry: (id) => {
    const entries = get().memoryEntries.filter((e) => e.id !== id)
    localStorage.setItem('acnoryx-memory', JSON.stringify(entries))
    set({ memoryEntries: entries })
  },
  clearMemory: () => {
    localStorage.removeItem('acnoryx-memory')
    set({ memoryEntries: [] })
  },

  // Tool config
  toolConfigs: loadToolConfigs(),
  setToolEnabled: (name, enabled) => {
    const configs = get().toolConfigs.map((t) => (t.name === name ? { ...t, enabled } : t))
    localStorage.setItem('acnoryx-tool-configs', JSON.stringify(configs))
    set({ toolConfigs: configs })
  },
  resetToolConfigs: () => {
    localStorage.removeItem('acnoryx-tool-configs')
    set({ toolConfigs: DEFAULT_TOOL_CONFIGS })
  },

  // Right sidebar
  rightSidebarVisible: false,
  setRightSidebarVisible: (visible) => set({ rightSidebarVisible: visible }),
  terminalEntries: [],
  addTerminalEntry: (entry) => {
    const entries = [...get().terminalEntries, entry].slice(-50) // keep last 50
    set({ terminalEntries: entries })
  },
  clearTerminalEntries: () => set({ terminalEntries: [] }),

  // Agent steps
  agentSteps: [],
  addAgentStep: (step) => set({ agentSteps: [...get().agentSteps, step] }),
  updateAgentStep: (id, updates) => {
    set({ agentSteps: get().agentSteps.map((s) => (s.id === id ? { ...s, ...updates } : s)) })
  },
  clearAgentSteps: () => set({ agentSteps: [] }),

  // Message queue
  queuedMessages: [],
  addQueuedMessage: (msg) => set({ queuedMessages: [...get().queuedMessages, msg] }),
  popQueuedMessage: () => {
    const msgs = get().queuedMessages
    if (msgs.length === 0) return undefined
    const [first, ...rest] = msgs
    set({ queuedMessages: rest })
    return first
  },
  clearQueuedMessages: () => set({ queuedMessages: [] }),

  // Global memory
  globalMemory: loadGlobalMemory(),
  addGlobalMemory: (entry) => {
    const updated = [...get().globalMemory, entry]
    set({ globalMemory: updated })
    localStorage.setItem('acnoryx-global-memory', JSON.stringify(updated))
  },
  removeGlobalMemory: (id) => {
    const updated = get().globalMemory.filter((e) => e.id !== id)
    set({ globalMemory: updated })
    localStorage.setItem('acnoryx-global-memory', JSON.stringify(updated))
  },

  // Sub-agent tasks
  subAgentTasks: [],
  addSubAgentTask: (task) => set({ subAgentTasks: [...get().subAgentTasks, task] }),
  updateSubAgentTask: (id, updates) => set({
    subAgentTasks: get().subAgentTasks.map((t) => t.id === id ? { ...t, ...updates } : t)
  }),
  clearSubAgentTasks: () => set({ subAgentTasks: [] }),

  // Custom root directory
  customRootDir: (() => { try { return localStorage.getItem('acnoryx-root-dir') } catch { return null } })(),
  setCustomRootDir: (dir) => {
    try { if (dir) localStorage.setItem('acnoryx-root-dir', dir); else localStorage.removeItem('acnoryx-root-dir') } catch { /* ignore */ }
    set({ customRootDir: dir })
  },
  resetAppState: () => {
    const keys = [
      'acnoryx-setup-done',
      'acnoryx-provider',
      'acnoryx-conversations',
      'acnoryx-workspace-perms',
      'acnoryx-workspace-path',
      'acnoryx-memory',
      'acnoryx-tool-configs',
      'acnoryx-exec-mode',
      'acnoryx-global-memory',
      'acnoryx-root-dir'
    ]
    for (const key of keys) {
      try { localStorage.removeItem(key) } catch { /* ignore */ }
    }

    set({
      screen: 'splash',
      providerConfig: DEFAULT_PROVIDER_CONFIG,
      conversations: [],
      activeConversationId: null,
      browserTabs: [],
      activeBrowserTab: null,
      browserVisible: false,
      settingsOpen: false,
      isStreaming: false,
      todoPlans: [],
      activePlanId: null,
      workspacePermissions: DEFAULT_PERMISSIONS,
      workspacePath: null,
      executionMode: 'ask',
      memoryEntries: [],
      toolConfigs: DEFAULT_TOOL_CONFIGS,
      rightSidebarVisible: false,
      terminalEntries: [],
      agentSteps: [],
      queuedMessages: [],
      globalMemory: [],
      subAgentTasks: [],
      customRootDir: null
    })
  }
}))
