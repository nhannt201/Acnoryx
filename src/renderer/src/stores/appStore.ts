import { create } from 'zustand'
import type {
  AppScreen,
  ProviderConfig,
  Conversation,
  BrowserTab,
  TodoPlan,
  WorkspacePermissions,
  MemoryEntry
} from '@/types'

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
  closeBrowserTab: (id: string) => void
  setActiveBrowserTab: (id: string | null) => void
  setBrowserVisible: (visible: boolean) => void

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

  // Memory
  memoryEntries: MemoryEntry[]
  addMemoryEntry: (entry: MemoryEntry) => void
  removeMemoryEntry: (id: string) => void
  clearMemory: () => void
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
    return data ? JSON.parse(data) : { provider: 'ollama', baseUrl: 'http://localhost:11434', model: '' }
  } catch {
    return { provider: 'ollama', baseUrl: 'http://localhost:11434', model: '' }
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
  },
  updateConversation: (id, updates) => {
    const convs = get().conversations.map((c) =>
      c.id === id ? { ...c, ...updates } : c
    )
    localStorage.setItem('acnoryx-conversations', JSON.stringify(convs))
    set({ conversations: convs })
  },
  deleteConversation: (id) => {
    const convs = get().conversations.filter((c) => c.id !== id)
    localStorage.setItem('acnoryx-conversations', JSON.stringify(convs))
    const activeId = get().activeConversationId === id ? null : get().activeConversationId
    set({ conversations: convs, activeConversationId: activeId })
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
      browserVisible: true
    })
  },
  closeBrowserTab: (id) => {
    const tabs = get().browserTabs.filter((t) => t.id !== id)
    const activeTab = get().activeBrowserTab === id
      ? (tabs.length > 0 ? tabs[0].id : null)
      : get().activeBrowserTab
    set({
      browserTabs: tabs,
      activeBrowserTab: activeTab,
      browserVisible: tabs.length > 0
    })
  },
  setActiveBrowserTab: (id) => set({ activeBrowserTab: id }),
  setBrowserVisible: (visible) => set({ browserVisible: visible }),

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
  }
}))
