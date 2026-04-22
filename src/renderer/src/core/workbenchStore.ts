import { create } from 'zustand'
import type {
  AppSettings,
  BrowserTabState,
  ExecutionPlan,
  FolderImportManifest,
  HistoryMessageRecord,
  OrchestrationCase,
  PlanItem,
  SessionRecord,
  SessionSummary,
  StreamStep
} from '@shared/contracts'
import { DEFAULT_SETTINGS as BASE_SETTINGS } from '@shared/contracts'

type PanelMode = 'chat_only' | 'chat_browser' | 'chat_terminal' | 'chat_browser_terminal'

interface WorkbenchState {
  settings: AppSettings
  sessions: SessionSummary[]
  activeSession: SessionRecord | null
  activeSessionId: string | null
  currentCase: OrchestrationCase | null
  steps: StreamStep[]
  browserTabs: BrowserTabState[]
  activeBrowserTabId: string | null
  terminalEntries: Array<{ id: string; command: string; output: string; status: 'running' | 'done' | 'failed'; createdAt: string }>
  panelMode: PanelMode
  settingsOpen: boolean
  loading: boolean
  isRunning: boolean
  setSettings: (settings: AppSettings) => void
  setSessions: (sessions: SessionSummary[]) => void
  setActiveSession: (session: SessionRecord | null) => void
  setActiveSessionId: (sessionId: string | null) => void
  setCurrentCase: (next: OrchestrationCase | null) => void
  setSteps: (steps: StreamStep[]) => void
  pushStep: (step: StreamStep) => void
  updateStep: (stepId: string, updates: Partial<StreamStep>) => void
  setBrowserTabs: (tabs: BrowserTabState[]) => void
  setActiveBrowserTabId: (tabId: string | null) => void
  setPanelMode: (mode: PanelMode) => void
  setSettingsOpen: (open: boolean) => void
  setLoading: (loading: boolean) => void
  setRunning: (running: boolean) => void
  upsertMessage: (message: HistoryMessageRecord) => void
  replacePlanAndTodos: (plan: ExecutionPlan | undefined, todos: PlanItem[]) => void
  addFolderImport: (folderImport: FolderImportManifest) => void
}

const SETTINGS_STORAGE_KEY = 'acnoryx-workbench-settings-v2'

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return BASE_SETTINGS
    return { ...BASE_SETTINGS, ...JSON.parse(raw) } as AppSettings
  } catch {
    return BASE_SETTINGS
  }
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  settings: loadSettings(),
  sessions: [],
  activeSession: null,
  activeSessionId: null,
  currentCase: null,
  steps: [],
  browserTabs: [],
  activeBrowserTabId: null,
  terminalEntries: [],
  panelMode: 'chat_browser_terminal',
  settingsOpen: false,
  loading: false,
  isRunning: false,
  setSettings: (settings) => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    set({ settings })
  },
  setSessions: (sessions) => set({ sessions }),
  setActiveSession: (activeSession) => set({
    activeSession,
    browserTabs: activeSession?.browserTabs || [],
    activeBrowserTabId: activeSession?.browserTabs[0]?.id || null
  }),
  setActiveSessionId: (activeSessionId) => set({ activeSessionId }),
  setCurrentCase: (currentCase) => set({ currentCase }),
  setSteps: (steps) => set({ steps }),
  pushStep: (step) => set({ steps: [...get().steps, step] }),
  updateStep: (stepId, updates) => set({
    steps: get().steps.map((step) => step.id === stepId ? { ...step, ...updates } : step)
  }),
  setBrowserTabs: (browserTabs) => set({
    browserTabs,
    activeBrowserTabId: browserTabs[0]?.id || get().activeBrowserTabId
  }),
  setActiveBrowserTabId: (activeBrowserTabId) => set({ activeBrowserTabId }),
  setPanelMode: (panelMode) => set({ panelMode }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setLoading: (loading) => set({ loading }),
  setRunning: (isRunning) => set({ isRunning }),
  upsertMessage: (message) => {
    const session = get().activeSession
    if (!session) return
    const history = [...session.history, message]
    set({ activeSession: { ...session, history, summary: { ...session.summary, updatedAt: message.timestamp } } })
  },
  replacePlanAndTodos: (plan, todos) => {
    const session = get().activeSession
    if (!session) return
    set({
      activeSession: { ...session, plan, todos }
    })
  },
  addFolderImport: (folderImport) => {
    const session = get().activeSession
    if (!session) return
    set({
      activeSession: { ...session, folderImports: [...session.folderImports, folderImport] }
    })
  }
}))
