import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
    onMaximizedChanged: (callback: (maximized: boolean) => void) => {
      ipcRenderer.on('window:maximized-changed', (_, maximized) => callback(maximized))
    }
  },
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  openFolder: (folderPath: string) => ipcRenderer.invoke('app:openFolder', folderPath),
  selectRootDir: () => ipcRenderer.invoke('app:selectRootDir'),
  selectFolderFiles: () => ipcRenderer.invoke('app:selectFolderFiles'),
  getDefaultWorkspace: () => ipcRenderer.invoke('app:getDefaultWorkspace'),
  ensureConversationWorkspace: (convId: string, customRoot?: string | null) => ipcRenderer.invoke('app:ensureConversationWorkspace', convId, customRoot),
  getRootDir: () => ipcRenderer.invoke('app:getRootDir'),
  migrateRootDir: (oldRoot: string, newRoot: string) => ipcRenderer.invoke('app:migrateRootDir', oldRoot, newRoot),
  // Conversation disk persistence
  saveConversation: (convId: string, data: object, customRoot?: string | null) =>
    ipcRenderer.invoke('app:saveConversation', convId, data, customRoot),
  loadConversations: (customRoot?: string | null) =>
    ipcRenderer.invoke('app:loadConversations', customRoot),
  deleteConversationFile: (convId: string, customRoot?: string | null) =>
    ipcRenderer.invoke('app:deleteConversation', convId, customRoot),
  searchConversations: (query: string, maxResults: number, customRoot?: string | null) =>
    ipcRenderer.invoke('app:searchConversations', query, maxResults, customRoot),
  saveMessageAttachments: (workspacePath: string, messageId: string, attachments: Array<{ name: string; content?: string; dataUrl?: string }>) =>
    ipcRenderer.invoke('app:saveMessageAttachments', workspacePath, messageId, attachments),
  resetAppData: (customRoot?: string | null) =>
    ipcRenderer.invoke('app:resetAppData', customRoot),
  onMigrationProgress: (cb: (progress: { done: number; total: number }) => void) => {
    const handler = (_: Electron.IpcRendererEvent, progress: { done: number; total: number }) => cb(progress)
    ipcRenderer.on('migration:progress', handler)
    return () => ipcRenderer.removeListener('migration:progress', handler)
  },
  tools: {
    readFile: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:readFile', workspace, path),
    writeFile: (workspace: string | null, path: string, content: string) =>
      ipcRenderer.invoke('tools:writeFile', workspace, path, content),
    updateFile: (workspace: string | null, path: string, oldContent: string, newContent: string) =>
      ipcRenderer.invoke('tools:updateFile', workspace, path, oldContent, newContent),
    deleteFile: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:deleteFile', workspace, path),
    listDirectory: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:listDirectory', workspace, path),
    searchFiles: (workspace: string | null, query: string, path: string) =>
      ipcRenderer.invoke('tools:searchFiles', workspace, query, path),
    copyFile: (workspace: string | null, src: string, dest: string) =>
      ipcRenderer.invoke('tools:copyFile', workspace, src, dest),
    moveFile: (workspace: string | null, src: string, dest: string) =>
      ipcRenderer.invoke('tools:moveFile', workspace, src, dest),
    fileInfo: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:fileInfo', workspace, path),
    inspectPath: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:inspectPath', workspace, path),
    directoryReport: (workspace: string | null, path: string, maxDepth?: number, maxEntries?: number) =>
      ipcRenderer.invoke('tools:directoryReport', workspace, path, maxDepth, maxEntries),
    scanFileWindows: (
      workspace: string | null,
      path: string,
      target?: string,
      startLine?: number,
      windowSize?: number,
      maxWindows?: number
    ) => ipcRenderer.invoke('tools:scanFileWindows', workspace, path, target, startLine, windowSize, maxWindows),
    createDirectory: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:createDirectory', workspace, path),
    fileExists: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:fileExists', workspace, path),
    matchFiles: (workspace: string | null, pattern: string, path: string) =>
      ipcRenderer.invoke('tools:matchFiles', workspace, pattern, path),
    duplicateFile: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:duplicateFile', workspace, path),
    readFileChunk: (workspace: string | null, path: string, startLine?: number, maxLines?: number) =>
      ipcRenderer.invoke('tools:readFileChunk', workspace, path, startLine, maxLines),
    summarizeFile: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:summarizeFile', workspace, path),
    listFileHistory: (workspace: string | null, path: string) =>
      ipcRenderer.invoke('tools:listFileHistory', workspace, path),
    restoreFileHistory: (workspace: string | null, path: string, snapshot: string) =>
      ipcRenderer.invoke('tools:restoreFileHistory', workspace, path, snapshot),
    runCommand: (workspace: string | null, command: string, cwd?: string) =>
      ipcRenderer.invoke('tools:runCommand', workspace, command, cwd),
    saveMemory: (workspace: string | null, key: string, value: string) =>
      ipcRenderer.invoke('tools:saveMemory', workspace, key, value),
    readMemory: (workspace: string | null, key?: string) =>
      ipcRenderer.invoke('tools:readMemory', workspace, key),
    logAttempt: (workspace: string | null, task: string, approach: string, error: string, lesson: string) =>
      ipcRenderer.invoke('tools:logAttempt', workspace, task, approach, error, lesson),
    gitCommit: (workspace: string | null, message: string) =>
      ipcRenderer.invoke('tools:gitCommit', workspace, message),
    gitRevert: (workspace: string | null, commit?: string) =>
      ipcRenderer.invoke('tools:gitRevert', workspace, commit),
    checkGit: () => ipcRenderer.invoke('tools:checkGit'),
    initWorkspace: (workspace: string, sourcePath?: string) =>
      ipcRenderer.invoke('tools:initWorkspace', workspace, sourcePath),
    resetWorkspace: (workspace: string) =>
      ipcRenderer.invoke('tools:resetWorkspace', workspace),
    exportWorkspace: (workspace: string, targetPath: string) =>
      ipcRenderer.invoke('tools:exportWorkspace', workspace, targetPath),
    browserNavigate: (url: string, tabId?: string) =>
      ipcRenderer.invoke('tools:browserNavigate', url, tabId),
    browserScreenshot: (fullPage: boolean, tabId?: string) =>
      ipcRenderer.invoke('tools:browserScreenshot', fullPage, tabId),
    browserClick: (selector?: string, x?: number, y?: number, tabId?: string) =>
      ipcRenderer.invoke('tools:browserClick', selector, x, y, tabId),
    browserType: (selector: string | undefined, text: string, submit: boolean, tabId?: string) =>
      ipcRenderer.invoke('tools:browserType', selector, text, submit, tabId),
    browserExtract: (selector: string, attribute?: string, tabId?: string) =>
      ipcRenderer.invoke('tools:browserExtract', selector, attribute, tabId),
    browserDom: (selector?: string, tabId?: string) =>
      ipcRenderer.invoke('tools:browserDom', selector, tabId),
    browserNewTab: (url: string) =>
      ipcRenderer.invoke('tools:browserNewTab', url),
    browserCloseTab: (tabId?: string) =>
      ipcRenderer.invoke('tools:browserCloseTab', tabId),
    browserActivateTab: (tabId: string) =>
      ipcRenderer.invoke('tools:browserActivateTab', tabId),
    browserCrop: (x: number, y: number, width: number, height: number, tabId?: string) =>
      ipcRenderer.invoke('tools:browserCrop', x, y, width, height, tabId),
    webSearch: (query: string, engine: string, numResults: number) =>
      ipcRenderer.invoke('tools:webSearch', query, engine, numResults),
    webScrape: (url: string, maxLength: number) =>
      ipcRenderer.invoke('tools:webScrape', url, maxLength),
    saveGlobalMemory: (key: string, value: string) =>
      ipcRenderer.invoke('tools:saveGlobalMemory', key, value),
    readGlobalMemory: (key?: string) =>
      ipcRenderer.invoke('tools:readGlobalMemory', key),
    searchChatHistory: (query: string, maxResults: number) =>
      ipcRenderer.invoke('tools:searchChatHistory', query, maxResults)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore
  window.electron = electronAPI
  // @ts-ignore
  window.api = api
}
