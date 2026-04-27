/// <reference types="vite/client" />

declare module '*.css' {
  const classes: { readonly [key: string]: string }
  export default classes
}

declare module '*.json' {
  const value: Record<string, unknown>
  export default value
}

declare interface Window {
  api: {
    window: {
      minimize: () => void
      maximize: () => void
      close: () => void
      isMaximized: () => Promise<boolean>
      onMaximizedChanged: (callback: (maximized: boolean) => void) => void
    }
    selectFolder: () => Promise<string | null>
    openFolder: (folderPath: string) => Promise<boolean>
    selectRootDir: () => Promise<string | null>
    selectFolderFiles: () => Promise<Array<{ name: string; path: string; size: number; content?: string }>>
    getDefaultWorkspace: () => Promise<string>
    ensureConversationWorkspace: (convId: string, customRoot?: string | null) => Promise<string>
    getRootDir: () => Promise<string>
    migrateRootDir: (oldRoot: string, newRoot: string) => Promise<{ success: boolean; moved: number; error?: string }>
    onMigrationProgress: (cb: (progress: { done: number; total: number }) => void) => () => void
    saveMessageAttachments: (workspacePath: string, messageId: string, attachments: Array<{ name: string; content?: string; dataUrl?: string }>) => Promise<Array<{ name: string; savedPath: string }> | { error: string }>
    // Conversation disk persistence
    saveConversation: (convId: string, data: object, customRoot?: string | null) => Promise<{ success: boolean; error?: string }>
    loadConversations: (customRoot?: string | null) => Promise<object[]>
    deleteConversationFile: (convId: string, customRoot?: string | null) => Promise<{ success: boolean; error?: string }>
    searchConversations: (query: string, maxResults: number, customRoot?: string | null) => Promise<Array<{ convId: string; title: string; excerpt: string; timestamp: number }>>
    resetAppData: (customRoot?: string | null) => Promise<{ success: boolean; error?: string }>
    tools: {
      readFile: (workspace: string | null, path: string) => Promise<string>
      writeFile: (workspace: string | null, path: string, content: string) => Promise<string>
      updateFile: (workspace: string | null, path: string, oldContent: string, newContent: string) => Promise<string>
      deleteFile: (workspace: string | null, path: string) => Promise<string>
      listDirectory: (workspace: string | null, path: string) => Promise<string>
      searchFiles: (workspace: string | null, query: string, path: string) => Promise<string>
      copyFile: (workspace: string | null, src: string, dest: string) => Promise<string>
      moveFile: (workspace: string | null, src: string, dest: string) => Promise<string>
      fileInfo: (workspace: string | null, path: string) => Promise<string>
      inspectPath: (workspace: string | null, path: string) => Promise<string>
      directoryReport: (workspace: string | null, path: string, maxDepth?: number, maxEntries?: number) => Promise<string>
      scanFileWindows: (workspace: string | null, path: string, target?: string, startLine?: number, windowSize?: number, maxWindows?: number) => Promise<string>
      createDirectory: (workspace: string | null, path: string) => Promise<string>
      fileExists: (workspace: string | null, path: string) => Promise<string>
      matchFiles: (workspace: string | null, pattern: string, path: string) => Promise<string>
      duplicateFile: (workspace: string | null, path: string) => Promise<string>
      readFileChunk: (workspace: string | null, path: string, startLine?: number, maxLines?: number) => Promise<string>
      summarizeFile: (workspace: string | null, path: string) => Promise<string>
      listFileHistory: (workspace: string | null, path: string) => Promise<string>
      restoreFileHistory: (workspace: string | null, path: string, snapshot: string) => Promise<string>
      runCommand: (workspace: string | null, command: string, cwd?: string) => Promise<string>
      saveMemory: (workspace: string | null, key: string, value: string) => Promise<string>
      readMemory: (workspace: string | null, key?: string) => Promise<string>
      logAttempt: (workspace: string | null, task: string, approach: string, error: string, lesson: string) => Promise<string>
      gitCommit: (workspace: string | null, message: string) => Promise<string>
      gitRevert: (workspace: string | null, commit?: string) => Promise<string>
      checkGit: () => Promise<boolean>
      initWorkspace: (workspace: string, sourcePath?: string) => Promise<string>
      resetWorkspace: (workspace: string) => Promise<string>
      exportWorkspace: (workspace: string, targetPath: string) => Promise<string>
      browserNavigate: (url: string, tabId?: string) => Promise<string>
      browserScreenshot: (fullPage: boolean, tabId?: string) => Promise<string>
      browserClick: (selector?: string, x?: number, y?: number, tabId?: string) => Promise<string>
      browserType: (selector: string | undefined, text: string, submit: boolean, tabId?: string) => Promise<string>
      browserExtract: (selector: string, attribute?: string, tabId?: string) => Promise<string>
      browserDom: (selector?: string, tabId?: string) => Promise<string>
      browserNewTab: (url: string) => Promise<string>
      browserCloseTab: (tabId?: string) => Promise<string>
      browserActivateTab: (tabId: string) => Promise<string>
      browserCrop: (x: number, y: number, width: number, height: number, tabId?: string) => Promise<string>
      webSearch: (query: string, engine: string, numResults: number) => Promise<string>
      webScrape: (url: string, maxLength: number) => Promise<string>
      saveGlobalMemory: (key: string, value: string) => Promise<string>
      readGlobalMemory: (key?: string) => Promise<string>
      searchChatHistory: (query: string, maxResults: number) => Promise<string>
    }
  }
  acnoryx: AcnoryxApi
}

import type { AppSettings, BrowserHostBounds, ElementPickRecord } from '@shared/contracts'

declare interface AcnoryxApi {
  window: { minimize: () => void; maximize: () => void; close: () => void; isMaximized: () => Promise<boolean>; onMaximizedChanged: (callback: (maximized: boolean) => void) => void }
  sessions: { list: (customRoot?: string | null) => Promise<unknown[]>; create: (settings: unknown, customRoot?: string | null) => Promise<unknown>; load: (sessionId: string, customRoot?: string | null) => Promise<unknown>; delete: (sessionId: string, customRoot?: string | null) => Promise<unknown>; appendMessage: (sessionId: string, message: unknown, customRoot?: string | null) => Promise<void>; savePlan: (sessionId: string, plan: unknown, customRoot?: string | null) => Promise<unknown>; saveTodos: (sessionId: string, todos: unknown[], customRoot?: string | null) => Promise<unknown>; createRun: (sessionId: string, summary: string, customRoot?: string | null) => Promise<unknown>; appendRunStep: (sessionId: string, runId: string, step: Record<string, unknown>, customRoot?: string | null) => Promise<boolean>; saveCaseState: (sessionId: string, caseState: unknown, customRoot?: string | null) => Promise<unknown> }
  imports: { files: (sessionId: string, filePaths: string[], modelInfo: Record<string, unknown>, customRoot?: string | null) => Promise<unknown>; folder: (sessionId: string, folderPath: string, modelInfo: Record<string, unknown>, customRoot?: string | null) => Promise<unknown> }
  browser: { getState: (sessionId: string) => Promise<{ sessionId: string; tabs: unknown[] }>; openTab: (sessionId: string, url: string) => Promise<unknown>; navigate: (sessionId: string, tabId: string, url: string) => Promise<unknown>; back: (sessionId: string, tabId: string) => Promise<unknown>; forward: (sessionId: string, tabId: string) => Promise<unknown>; reload: (sessionId: string, tabId: string) => Promise<unknown>; closeTab: (sessionId: string, tabId: string) => Promise<unknown>; syncHost: (sessionId: string, tabId: string, bounds: unknown) => Promise<void>; hideHost: () => Promise<void>; screenshot: (sessionId: string, tabId: string, fullPage: boolean) => Promise<string>; attachPage: (sessionId: string, tabId: string) => Promise<unknown>; extractText: (tabId: string) => Promise<unknown>; click: (tabId: string, selector: string) => Promise<unknown>; type: (tabId: string, selector: string, text: string) => Promise<unknown>; pickElement: (sessionId: string, tabId: string, customRoot?: string | null) => Promise<unknown>; pickElementAt: (sessionId: string, tabId: string, point: { x: number; y: number; renderedWidth: number; renderedHeight: number }) => Promise<unknown>; savePick: (sessionId: string, pick: unknown, customRoot?: string | null) => Promise<unknown>; onStateChanged: (callback: (payload: { sessionId: string; tabs: unknown[] }) => void) => () => void }
  dialogs: { selectFiles: () => Promise<string[]>; selectFolder: () => Promise<string> }
  terminal: { runCommand: (workspace: string, command: string, cwd?: string) => Promise<{ output: string; success: boolean }> }
  system: { openPath: (targetPath: string) => Promise<void>; getRoot: (customRoot?: string | null) => Promise<string>; disposeBrowser: () => Promise<void> }
}

declare interface Window {
  acnoryx: AcnoryxApi
  i18n: import('i18next').TFunction
import type { AppSettings, BrowserHostBounds, ElementPickRecord } from '@shared/contracts'

declare interface AcnoryxApi {
  window: { minimize: () => void; maximize: () => void; close: () => void; isMaximized: () => Promise<boolean>; onMaximizedChanged: (callback: (maximized: boolean) => void) => void }
  sessions: { list: (customRoot?: string | null) => Promise<unknown[]>; create: (settings: unknown, customRoot?: string | null) => Promise<unknown>; load: (sessionId: string, customRoot?: string | null) => Promise<unknown>; delete: (sessionId: string, customRoot?: string | null) => Promise<unknown>; appendMessage: (sessionId: string, message: unknown, customRoot?: string | null) => Promise<void>; savePlan: (sessionId: string, plan: unknown, customRoot?: string | null) => Promise<unknown>; saveTodos: (sessionId: string, todos: unknown[], customRoot?: string | null) => Promise<unknown>; createRun: (sessionId: string, summary: string, customRoot?: string | null) => Promise<unknown>; appendRunStep: (sessionId: string, runId: string, step: Record<string, unknown>, customRoot?: string | null) => Promise<boolean>; saveCaseState: (sessionId: string, caseState: unknown, customRoot?: string | null) => Promise<unknown> }
  imports: { files: (sessionId: string, filePaths: string[], modelInfo: Record<string, unknown>, customRoot?: string | null) => Promise<unknown>; folder: (sessionId: string, folderPath: string, modelInfo: Record<string, unknown>, customRoot?: string | null) => Promise<unknown> }
  browser: { getState: (sessionId: string) => Promise<{ sessionId: string; tabs: unknown[] }>; openTab: (sessionId: string, url: string) => Promise<unknown>; navigate: (sessionId: string, tabId: string, url: string) => Promise<unknown>; back: (sessionId: string, tabId: string) => Promise<unknown>; forward: (sessionId: string, tabId: string) => Promise<unknown>; reload: (sessionId: string, tabId: string) => Promise<unknown>; closeTab: (sessionId: string, tabId: string) => Promise<unknown>; syncHost: (sessionId: string, tabId: string, bounds: unknown) => Promise<void>; hideHost: () => Promise<void>; screenshot: (sessionId: string, tabId: string, fullPage: boolean) => Promise<string>; attachPage: (sessionId: string, tabId: string) => Promise<unknown>; extractText: (tabId: string) => Promise<unknown>; click: (tabId: string, selector: string) => Promise<unknown>; type: (tabId: string, selector: string, text: string) => Promise<unknown>; pickElement: (sessionId: string, tabId: string, customRoot?: string | null) => Promise<unknown>; pickElementAt: (sessionId: string, tabId: string, point: { x: number; y: number; renderedWidth: number; renderedHeight: number }) => Promise<unknown>; savePick: (sessionId: string, pick: unknown, customRoot?: string | null) => Promise<unknown>; onStateChanged: (callback: (payload: { sessionId: string; tabs: unknown[] }) => void) => () => void }
  dialogs: { selectFiles: () => Promise<string[]>; selectFolder: () => Promise<string> }
  terminal: { runCommand: (workspace: string, command: string, cwd?: string) => Promise<{ output: string; success: boolean }> }
  system: { openPath: (targetPath: string) => Promise<void>; getRoot: (customRoot?: string | null) => Promise<string>; disposeBrowser: () => Promise<void> }
}

declare interface Window {
  acnoryx: AcnoryxApi
  i18n: import('i18next').TFunction
}
