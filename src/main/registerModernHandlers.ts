import { dialog, ipcMain, shell, type BrowserWindow } from 'electron'
import { randomUUID } from 'crypto'
import { exec } from 'child_process'
import { promisify } from 'util'
import type {
  AppSettings,
  BrowserHostBounds,
  BrowserTabState,
  ElementPickRecord,
  ExecutionPlan,
  HistoryMessageRecord,
  OrchestrationCase,
  PlanItem
} from '@shared/contracts'
import { browserService } from './services/browserService'
import { sessionStore } from './services/sessionStore'

const execAsync = promisify(exec)
let registered = false

export function registerModernHandlers(mainWindow: BrowserWindow): void {
  browserService.subscribe(mainWindow)
  if (registered) return
  registered = true

  ipcMain.handle('acnoryx:sessions:list', async (_, customRoot?: string) => {
    return await sessionStore.listSessions(customRoot)
  })

  ipcMain.handle('acnoryx:sessions:create', async (_, settings: AppSettings, customRoot?: string) => {
    return await sessionStore.createSession(settings, customRoot)
  })

  ipcMain.handle('acnoryx:sessions:load', async (_, sessionId: string, customRoot?: string) => {
    return await sessionStore.loadSession(sessionId, customRoot)
  })

  ipcMain.handle('acnoryx:sessions:delete', async (_, sessionId: string, customRoot?: string) => {
    return await sessionStore.deleteSession(sessionId, customRoot)
  })

  ipcMain.handle('acnoryx:sessions:appendMessage', async (_, sessionId: string, message: HistoryMessageRecord, customRoot?: string) => {
    return await sessionStore.appendHistoryMessage(sessionId, message, customRoot)
  })

  ipcMain.handle('acnoryx:sessions:savePlan', async (_, sessionId: string, plan: ExecutionPlan, customRoot?: string) => {
    return await sessionStore.savePlan(sessionId, plan, customRoot)
  })

  ipcMain.handle('acnoryx:sessions:saveTodos', async (_, sessionId: string, todos: PlanItem[], customRoot?: string) => {
    return await sessionStore.saveTodos(sessionId, todos, customRoot)
  })

  ipcMain.handle('acnoryx:sessions:createRun', async (_, sessionId: string, summary: string, customRoot?: string) => {
    return await sessionStore.createRun(sessionId, summary, customRoot)
  })

  ipcMain.handle('acnoryx:sessions:appendRunStep', async (_, sessionId: string, runId: string, step: Record<string, unknown>, customRoot?: string) => {
    await sessionStore.appendRunStep(sessionId, runId, step, customRoot)
    return true
  })

  ipcMain.handle('acnoryx:sessions:saveCaseState', async (_, sessionId: string, caseState: OrchestrationCase, customRoot?: string) => {
    return await sessionStore.saveCaseState(sessionId, caseState, customRoot)
  })

  ipcMain.handle('acnoryx:imports:files', async (_, sessionId: string, filePaths: string[], modelInfo: Record<string, unknown>, customRoot?: string) => {
    return await sessionStore.importFileAttachments(sessionId, filePaths, {
      provider: String(modelInfo.provider || 'ollama'),
      modelId: String(modelInfo.modelId || ''),
      maxContextTokens: typeof modelInfo.maxContextTokens === 'number' ? modelInfo.maxContextTokens : null,
      supportsTools: Boolean(modelInfo.supportsTools),
      supportsVision: Boolean(modelInfo.supportsVision)
    }, customRoot)
  })

  ipcMain.handle('acnoryx:imports:folder', async (_, sessionId: string, folderPath: string, modelInfo: Record<string, unknown>, customRoot?: string) => {
    return await sessionStore.importFolderAttachment(sessionId, folderPath, {
      provider: String(modelInfo.provider || 'ollama'),
      modelId: String(modelInfo.modelId || ''),
      maxContextTokens: typeof modelInfo.maxContextTokens === 'number' ? modelInfo.maxContextTokens : null,
      supportsTools: Boolean(modelInfo.supportsTools),
      supportsVision: Boolean(modelInfo.supportsVision)
    }, customRoot)
  })

  ipcMain.handle('acnoryx:browser:getState', async (_, sessionId: string) => {
    const liveTabs = await browserService.getTabs(sessionId)
    const tabs = liveTabs.length > 0
      ? liveTabs
      : ((await sessionStore.loadSession(sessionId))?.browserTabs || [])
    return { sessionId, tabs }
  })

  ipcMain.handle('acnoryx:browser:openTab', async (_, sessionId: string, url: string) => {
    return await browserService.openTab(sessionId, url)
  })

  ipcMain.handle('acnoryx:browser:navigate', async (_, sessionId: string, tabId: string, url: string) => {
    return await browserService.navigate(sessionId, tabId, url)
  })

  ipcMain.handle('acnoryx:browser:back', async (_, sessionId: string, tabId: string) => {
    return await browserService.back(sessionId, tabId)
  })

  ipcMain.handle('acnoryx:browser:forward', async (_, sessionId: string, tabId: string) => {
    return await browserService.forward(sessionId, tabId)
  })

  ipcMain.handle('acnoryx:browser:reload', async (_, sessionId: string, tabId: string) => {
    return await browserService.reload(sessionId, tabId)
  })

  ipcMain.handle('acnoryx:browser:closeTab', async (_, sessionId: string, tabId: string) => {
    await browserService.closeTab(sessionId, tabId)
    return true
  })

  ipcMain.handle('acnoryx:browser:syncHost', async (_, sessionId: string, tabId: string, bounds: BrowserHostBounds) => {
    await browserService.syncHost(sessionId, tabId, bounds)
    return true
  })

  ipcMain.handle('acnoryx:browser:hideHost', async () => {
    browserService.hideHost()
    return true
  })

  ipcMain.handle('acnoryx:browser:screenshot', async (_, sessionId: string, tabId: string, fullPage: boolean) => {
    return await browserService.screenshot(sessionId, tabId, fullPage)
  })

  ipcMain.handle('acnoryx:browser:attachPage', async (_, sessionId: string, tabId: string) => {
    return await browserService.attachCurrentPage(sessionId, tabId)
  })

  ipcMain.handle('acnoryx:browser:extractText', async (_, tabId: string) => {
    return await browserService.extractText(tabId)
  })

  ipcMain.handle('acnoryx:browser:click', async (_, tabId: string, selector: string) => {
    await browserService.click(tabId, selector)
    return true
  })

  ipcMain.handle('acnoryx:browser:type', async (_, tabId: string, selector: string, text: string) => {
    await browserService.type(tabId, selector, text)
    return true
  })

  ipcMain.handle('acnoryx:browser:pickElement', async (_, sessionId: string, tabId: string, customRoot?: string) => {
    const record = await browserService.pickElement(sessionId, tabId)
    return await sessionStore.saveElementPick(sessionId, record, customRoot)
  })

  ipcMain.handle(
    'acnoryx:browser:pickElementAt',
    async (_, sessionId: string, tabId: string, point: { x: number; y: number; renderedWidth: number; renderedHeight: number }) => {
      return await browserService.pickElementAt(sessionId, tabId, point)
    }
  )

  ipcMain.handle('acnoryx:browser:savePick', async (_, sessionId: string, pick: Omit<ElementPickRecord, 'id' | 'createdAt'>, customRoot?: string) => {
    const record: ElementPickRecord = {
      ...pick,
      id: randomUUID(),
      createdAt: new Date().toISOString()
    }
    return await sessionStore.saveElementPick(sessionId, record, customRoot)
  })

  ipcMain.handle('acnoryx:dialog:selectFiles', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile', 'multiSelections']
    })
    return result.canceled ? [] : result.filePaths
  })

  ipcMain.handle('acnoryx:dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory']
    })
    return result.canceled ? null : result.filePaths[0]
  })

  ipcMain.handle('acnoryx:terminal:runCommand', async (_, workspace: string, command: string, cwd?: string) => {
    const workDir = cwd || workspace
    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: workDir,
        timeout: 60000,
        maxBuffer: 2 * 1024 * 1024,
        env: { ...process.env, WORKSPACE: workspace },
        shell: process.platform === 'win32' ? 'powershell.exe' : '/bin/sh'
      })
      return {
        success: true,
        command,
        cwd: workDir,
        output: `${stdout}${stderr ? `\n${stderr}` : ''}`.trim() || '(no output)'
      }
    } catch (error) {
      const failure = error as { message?: string; stdout?: string; stderr?: string; code?: number }
      return {
        success: false,
        command,
        cwd: workDir,
        output: [
          `Exit code: ${failure.code || 'unknown'}`,
          failure.stdout || '',
          failure.stderr || '',
          failure.message || ''
        ].filter(Boolean).join('\n').slice(0, 50000)
      }
    }
  })

  ipcMain.handle('acnoryx:system:openPath', async (_, targetPath: string) => {
    await shell.openPath(targetPath)
    return true
  })

  ipcMain.handle('acnoryx:system:getRoot', async (_, customRoot?: string) => {
    return await sessionStore.ensureRoot(customRoot)
  })

  ipcMain.handle('acnoryx:system:disposeBrowser', async () => {
    browserService.hideHost()
    const empty: BrowserTabState[] = []
    mainWindow.webContents.send('acnoryx:browser-state', { sessionId: '', tabs: empty })
    return true
  })
}
