import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  AppSettings,
  BrowserHostBounds,
  BrowserPageAttachment,
  ElementPickRecord,
  ExecutionPlan,
  FolderImportManifest,
  HistoryMessageRecord,
  OrchestrationCase,
  PlanItem,
  SessionRecord,
  SessionSummary
} from '@shared/contracts'

declare global {
  interface Window {
    electron: ElectronAPI
    acnoryx: {
      window: {
        minimize: () => void
        maximize: () => void
        close: () => void
        isMaximized: () => Promise<boolean>
        onMaximizedChanged: (callback: (maximized: boolean) => void) => () => void
      }
      sessions: {
        list: (customRoot?: string | null) => Promise<SessionSummary[]>
        create: (settings: AppSettings, customRoot?: string | null) => Promise<SessionSummary>
        load: (sessionId: string, customRoot?: string | null) => Promise<SessionRecord | null>
        delete: (sessionId: string, customRoot?: string | null) => Promise<boolean>
        appendMessage: (sessionId: string, message: HistoryMessageRecord, customRoot?: string | null) => Promise<HistoryMessageRecord>
        savePlan: (sessionId: string, plan: ExecutionPlan, customRoot?: string | null) => Promise<ExecutionPlan>
        saveTodos: (sessionId: string, todos: PlanItem[], customRoot?: string | null) => Promise<PlanItem[]>
        createRun: (sessionId: string, summary: string, customRoot?: string | null) => Promise<{ runId: string; runPath: string }>
        appendRunStep: (sessionId: string, runId: string, step: Record<string, unknown>, customRoot?: string | null) => Promise<boolean>
        saveCaseState: (sessionId: string, caseState: OrchestrationCase, customRoot?: string | null) => Promise<OrchestrationCase>
      }
      imports: {
        files: (sessionId: string, filePaths: string[], modelInfo: Record<string, unknown>, customRoot?: string | null) => Promise<unknown[]>
        folder: (sessionId: string, folderPath: string, modelInfo: Record<string, unknown>, customRoot?: string | null) => Promise<FolderImportManifest>
      }
      browser: {
        getState: (sessionId: string) => Promise<{ sessionId: string; tabs: unknown[] }>
        openTab: (sessionId: string, url: string) => Promise<unknown>
        navigate: (sessionId: string, tabId: string, url: string) => Promise<unknown>
        back: (sessionId: string, tabId: string) => Promise<unknown>
        forward: (sessionId: string, tabId: string) => Promise<unknown>
        reload: (sessionId: string, tabId: string) => Promise<unknown>
        closeTab: (sessionId: string, tabId: string) => Promise<boolean>
        syncHost: (sessionId: string, tabId: string, bounds: BrowserHostBounds) => Promise<boolean>
        hideHost: () => Promise<boolean>
        screenshot: (sessionId: string, tabId: string, fullPage: boolean) => Promise<string>
        attachPage: (sessionId: string, tabId: string) => Promise<BrowserPageAttachment>
        extractText: (tabId: string) => Promise<string>
        click: (tabId: string, selector: string) => Promise<boolean>
        type: (tabId: string, selector: string, text: string) => Promise<boolean>
        pickElement: (sessionId: string, tabId: string, customRoot?: string | null) => Promise<ElementPickRecord>
        pickElementAt: (sessionId: string, tabId: string, point: { x: number; y: number; renderedWidth: number; renderedHeight: number }) => Promise<ElementPickRecord>
        savePick: (sessionId: string, pick: Omit<ElementPickRecord, 'id' | 'createdAt'>, customRoot?: string | null) => Promise<ElementPickRecord>
        onStateChanged: (callback: (payload: { sessionId: string; tabs: unknown[] }) => void) => () => void
      }
      dialogs: {
        selectFiles: () => Promise<string[]>
        selectFolder: () => Promise<string | null>
      }
      terminal: {
        runCommand: (workspace: string, command: string, cwd?: string) => Promise<{ success: boolean; command: string; cwd: string; output: string }>
      }
      system: {
        openPath: (targetPath: string) => Promise<boolean>
        getRoot: (customRoot?: string | null) => Promise<string>
        disposeBrowser: () => Promise<boolean>
      }
    }
  }
}

export {}
