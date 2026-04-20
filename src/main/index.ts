import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join, relative } from 'path'
import { mkdirSync, readdirSync, readFileSync, statSync, copyFileSync, existsSync } from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { registerToolHandlers } from './toolHandlers'

/** Recursively copy a directory, sending progress events over IPC to the renderer */
function copyDirWithProgress(
  src: string,
  dest: string,
  win: BrowserWindow,
  counter: { done: number; total: number }
) {
  mkdirSync(dest, { recursive: true })
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const srcPath = join(src, entry.name)
    const destPath = join(dest, entry.name)
    if (entry.isDirectory()) {
      copyDirWithProgress(srcPath, destPath, win, counter)
    } else {
      try {
        copyFileSync(srcPath, destPath)
      } catch { /* skip unreadable */ }
      counter.done++
      win.webContents.send('migration:progress', { done: counter.done, total: counter.total })
    }
  }
}

/** Count all files in a directory recursively */
function countFiles(dir: string): number {
  if (!existsSync(dir)) return 0
  let count = 0
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        count += countFiles(join(dir, entry.name))
      } else {
        count++
      }
    }
  } catch { /* skip */ }
  return count
}

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#ffffff',
      symbolColor: '#2D3B46',
      height: 36
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webviewTag: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Intercept any in-page navigation to external URLs and open them in the OS browser
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const internalOrigin = is.dev
      ? (process.env['ELECTRON_RENDERER_URL'] ?? '')
      : `file://`
    if (!url.startsWith(internalOrigin)) {
      event.preventDefault()
      shell.openExternal(url)
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // Window control handlers
  ipcMain.on('window:minimize', () => mainWindow.minimize())
  ipcMain.on('window:maximize', () => {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
  })
  ipcMain.on('window:close', () => mainWindow.close())
  ipcMain.handle('window:isMaximized', () => mainWindow.isMaximized())

  mainWindow.on('maximize', () => {
    mainWindow.webContents.send('window:maximized-changed', true)
  })
  mainWindow.on('unmaximize', () => {
    mainWindow.webContents.send('window:maximized-changed', false)
  })

  // Dialog handlers
  ipcMain.handle('dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  // Get/create a per-conversation workspace under <root>/workspaces/<convId>
  // Also creates a history/ subfolder inside each workspace
  ipcMain.handle('app:ensureConversationWorkspace', (_, convId: string, customRoot?: string) => {
    const root = customRoot || join(app.getPath('home'), '.acnoryx')
    const base = join(root, 'workspaces', convId)
    mkdirSync(base, { recursive: true })
    mkdirSync(join(base, 'history'), { recursive: true })
    return base
  })

  // Migrate data from oldRoot to newRoot with IPC progress events
  ipcMain.handle('app:migrateRootDir', async (_, oldRoot: string, newRoot: string) => {
    mkdirSync(newRoot, { recursive: true })
    const total = countFiles(oldRoot)
    if (total === 0) return { success: true, moved: 0 }
    const counter = { done: 0, total }
    mainWindow.webContents.send('migration:progress', { done: 0, total })
    try {
      copyDirWithProgress(oldRoot, newRoot, mainWindow, counter)
      return { success: true, moved: counter.done }
    } catch (err) {
      return { success: false, error: String(err) }
    }
  })

  // Get root Acnoryx directory (~/.acnoryx)
  ipcMain.handle('app:getRootDir', () => {
    const root = join(app.getPath('home'), '.acnoryx')
    mkdirSync(root, { recursive: true })
    return root
  })

  // Open a folder in the OS file explorer
  ipcMain.handle('app:openFolder', (_, folderPath: string) => {
    shell.openPath(folderPath)
    return true
  })

  // Pick a new root directory — returns the selected path
  ipcMain.handle('app:selectRootDir', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Chọn thư mục gốc Acnoryx'
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  // Select a folder and return all readable files inside (flat, max 50, <5MB each)
  ipcMain.handle('app:selectFolderFiles', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      title: 'Chọn thư mục để đính kèm'
    })
    if (result.canceled || result.filePaths.length === 0) return []
    const folderPath = result.filePaths[0]
    const MAX_FILE_SIZE = 5 * 1024 * 1024
    const MAX_FILES = 50
    const TEXT_EXTS = new Set(['.txt','.md','.json','.yaml','.yml','.toml','.csv','.html','.css','.js','.ts','.jsx','.tsx','.py','.sh','.bat','.xml','.sql','.env','.gitignore','.ini','.cfg','.conf'])
    const files: { name: string; path: string; size: number; content?: string }[] = []
    const walk = (dir: string, depth: number) => {
      if (depth > 3 || files.length >= MAX_FILES) return
      try {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
          const full = join(dir, entry.name)
          if (entry.isDirectory()) { walk(full, depth + 1); continue }
          const stat = statSync(full)
          if (stat.size > MAX_FILE_SIZE) continue
          const ext = entry.name.includes('.') ? '.' + entry.name.split('.').pop()!.toLowerCase() : ''
          const isText = TEXT_EXTS.has(ext)
          const relativeName = full.replace(folderPath, '').replace(/^[\/\\]/, '')
          const item: { name: string; path: string; size: number; content?: string } = { name: relativeName, path: full, size: stat.size }
          if (isText && stat.size < 1024 * 1024) {
            try { item.content = readFileSync(full, 'utf8') } catch { /* skip */ }
          }
          files.push(item)
          if (files.length >= MAX_FILES) return
        }
      } catch { /* skip unreadable dirs */ }
    }
    walk(folderPath, 0)
    return files
  })

}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.acnoryx.agent')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerToolHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
