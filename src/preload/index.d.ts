import { ElectronAPI } from '@electron-toolkit/preload'

interface WindowAPI {
  minimize: () => void
  maximize: () => void
  close: () => void
  isMaximized: () => Promise<boolean>
  onMaximizedChanged: (callback: (maximized: boolean) => void) => void
}

interface ToolsAPI {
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
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      window: WindowAPI
      selectFolder: () => Promise<string | null>
      openFolder: (folderPath: string) => Promise<boolean>
      selectRootDir: () => Promise<string | null>
      selectFolderFiles: () => Promise<Array<{ name: string; path: string; size: number; content?: string }>>
      getDefaultWorkspace: () => Promise<string>
      ensureConversationWorkspace: (convId: string, customRoot?: string | null) => Promise<string>
      getRootDir: () => Promise<string>
      saveMessageAttachments: (workspacePath: string, messageId: string, attachments: Array<{ name: string; content?: string; dataUrl?: string }>) => Promise<Array<{ name: string; savedPath: string }> | { error: string }>
      resetAppData: (customRoot?: string | null) => Promise<{ success: boolean; error?: string }>
      tools: ToolsAPI
    }
  }
}
