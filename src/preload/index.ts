import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  AppSettings,
  BrowserHostBounds,
  ElementPickRecord,
  ExecutionPlan,
  HistoryMessageRecord,
  OrchestrationCase,
  PlanItem
} from '@shared/contracts'

const acnoryx = {
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
    onMaximizedChanged: (callback: (maximized: boolean) => void) => {
      const handler = (_: Electron.IpcRendererEvent, maximized: boolean) => callback(maximized)
      ipcRenderer.on('window:maximized-changed', handler)
      return () => ipcRenderer.removeListener('window:maximized-changed', handler)
    }
  },
  sessions: {
    list: (customRoot?: string | null) => ipcRenderer.invoke('acnoryx:sessions:list', customRoot),
    create: (settings: AppSettings, customRoot?: string | null) => ipcRenderer.invoke('acnoryx:sessions:create', settings, customRoot),
    load: (sessionId: string, customRoot?: string | null) => ipcRenderer.invoke('acnoryx:sessions:load', sessionId, customRoot),
    delete: (sessionId: string, customRoot?: string | null) => ipcRenderer.invoke('acnoryx:sessions:delete', sessionId, customRoot),
    appendMessage: (sessionId: string, message: HistoryMessageRecord, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:sessions:appendMessage', sessionId, message, customRoot),
    savePlan: (sessionId: string, plan: ExecutionPlan, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:sessions:savePlan', sessionId, plan, customRoot),
    saveTodos: (sessionId: string, todos: PlanItem[], customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:sessions:saveTodos', sessionId, todos, customRoot),
    createRun: (sessionId: string, summary: string, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:sessions:createRun', sessionId, summary, customRoot),
    appendRunStep: (sessionId: string, runId: string, step: Record<string, unknown>, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:sessions:appendRunStep', sessionId, runId, step, customRoot),
    saveCaseState: (sessionId: string, caseState: OrchestrationCase, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:sessions:saveCaseState', sessionId, caseState, customRoot)
  },
  imports: {
    files: (sessionId: string, filePaths: string[], modelInfo: Record<string, unknown>, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:imports:files', sessionId, filePaths, modelInfo, customRoot),
    folder: (sessionId: string, folderPath: string, modelInfo: Record<string, unknown>, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:imports:folder', sessionId, folderPath, modelInfo, customRoot)
  },
  browser: {
    getState: (sessionId: string) => ipcRenderer.invoke('acnoryx:browser:getState', sessionId),
    openTab: (sessionId: string, url: string) => ipcRenderer.invoke('acnoryx:browser:openTab', sessionId, url),
    navigate: (sessionId: string, tabId: string, url: string) => ipcRenderer.invoke('acnoryx:browser:navigate', sessionId, tabId, url),
    back: (sessionId: string, tabId: string) => ipcRenderer.invoke('acnoryx:browser:back', sessionId, tabId),
    forward: (sessionId: string, tabId: string) => ipcRenderer.invoke('acnoryx:browser:forward', sessionId, tabId),
    reload: (sessionId: string, tabId: string) => ipcRenderer.invoke('acnoryx:browser:reload', sessionId, tabId),
    closeTab: (sessionId: string, tabId: string) => ipcRenderer.invoke('acnoryx:browser:closeTab', sessionId, tabId),
    syncHost: (sessionId: string, tabId: string, bounds: BrowserHostBounds) =>
      ipcRenderer.invoke('acnoryx:browser:syncHost', sessionId, tabId, bounds),
    hideHost: () => ipcRenderer.invoke('acnoryx:browser:hideHost'),
    screenshot: (sessionId: string, tabId: string, fullPage: boolean) =>
      ipcRenderer.invoke('acnoryx:browser:screenshot', sessionId, tabId, fullPage),
    attachPage: (sessionId: string, tabId: string) => ipcRenderer.invoke('acnoryx:browser:attachPage', sessionId, tabId),
    extractText: (tabId: string) => ipcRenderer.invoke('acnoryx:browser:extractText', tabId),
    click: (tabId: string, selector: string) => ipcRenderer.invoke('acnoryx:browser:click', tabId, selector),
    type: (tabId: string, selector: string, text: string) => ipcRenderer.invoke('acnoryx:browser:type', tabId, selector, text),
    pickElement: (sessionId: string, tabId: string, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:browser:pickElement', sessionId, tabId, customRoot),
    pickElementAt: (sessionId: string, tabId: string, point: { x: number; y: number; renderedWidth: number; renderedHeight: number }) =>
      ipcRenderer.invoke('acnoryx:browser:pickElementAt', sessionId, tabId, point),
    savePick: (sessionId: string, pick: Omit<ElementPickRecord, 'id' | 'createdAt'>, customRoot?: string | null) =>
      ipcRenderer.invoke('acnoryx:browser:savePick', sessionId, pick, customRoot),
    onStateChanged: (callback: (payload: { sessionId: string; tabs: unknown[] }) => void) => {
      const handler = (_: Electron.IpcRendererEvent, payload: { sessionId: string; tabs: unknown[] }) => callback(payload)
      ipcRenderer.on('acnoryx:browser-state', handler)
      return () => ipcRenderer.removeListener('acnoryx:browser-state', handler)
    }
  },
  dialogs: {
    selectFiles: () => ipcRenderer.invoke('acnoryx:dialog:selectFiles'),
    selectFolder: () => ipcRenderer.invoke('acnoryx:dialog:selectFolder')
  },
  terminal: {
    runCommand: (workspace: string, command: string, cwd?: string) =>
      ipcRenderer.invoke('acnoryx:terminal:runCommand', workspace, command, cwd)
  },
  system: {
    openPath: (targetPath: string) => ipcRenderer.invoke('acnoryx:system:openPath', targetPath),
    getRoot: (customRoot?: string | null) => ipcRenderer.invoke('acnoryx:system:getRoot', customRoot),
    disposeBrowser: () => ipcRenderer.invoke('acnoryx:system:disposeBrowser')
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('acnoryx', acnoryx)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore
  window.electron = electronAPI
  // @ts-ignore
  window.acnoryx = acnoryx
}
