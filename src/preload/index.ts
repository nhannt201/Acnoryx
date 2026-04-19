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
    browserNavigate: (url: string) =>
      ipcRenderer.invoke('tools:browserNavigate', url),
    browserScreenshot: (fullPage: boolean) =>
      ipcRenderer.invoke('tools:browserScreenshot', fullPage),
    browserClick: (selector?: string, x?: number, y?: number) =>
      ipcRenderer.invoke('tools:browserClick', selector, x, y),
    browserType: (selector: string | undefined, text: string, submit: boolean) =>
      ipcRenderer.invoke('tools:browserType', selector, text, submit),
    browserExtract: (selector: string, attribute?: string) =>
      ipcRenderer.invoke('tools:browserExtract', selector, attribute),
    browserDom: (selector?: string) =>
      ipcRenderer.invoke('tools:browserDom', selector),
    browserNewTab: (url: string) =>
      ipcRenderer.invoke('tools:browserNewTab', url),
    browserCloseTab: (tabId?: string) =>
      ipcRenderer.invoke('tools:browserCloseTab', tabId),
    browserCrop: (x: number, y: number, width: number, height: number) =>
      ipcRenderer.invoke('tools:browserCrop', x, y, width, height),
    webSearch: (query: string, engine: string, numResults: number) =>
      ipcRenderer.invoke('tools:webSearch', query, engine, numResults),
    webScrape: (url: string, maxLength: number) =>
      ipcRenderer.invoke('tools:webScrape', url, maxLength)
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
