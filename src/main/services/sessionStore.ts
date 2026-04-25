import { createHash, randomUUID } from 'crypto'
import { app } from 'electron'
import { basename, dirname, extname, join, relative } from 'path'
import {
  copyFile,
  cp,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile
} from 'fs/promises'
import { existsSync } from 'fs'
import type {
  AppSettings,
  AttachmentKind,
  AttachmentManifest,
  BrowserTabState,
  ElementPickRecord,
  ExecutionPlan,
  FolderImportManifest,
  HistoryMessageRecord,
  OrchestrationCase,
  PlanItem,
  SessionRecord,
  SessionSummary
} from '@shared/contracts'
import { chooseAttachmentStrategy, createCapabilityFromRuntime } from '@shared/modelRegistry'

const DEFAULT_IGNORE_NAMES = new Set([
  '.git',
  '.cache',
  '.DS_Store',
  'Thumbs.db',
  'node_modules',
  'dist',
  'build',
  'coverage',
  'tmp',
  'logs'
])

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.json', '.yaml', '.yml', '.xml', '.csv', '.ts', '.tsx', '.js', '.jsx', '.css', '.html',
  '.py', '.go', '.rs', '.java', '.c', '.cpp', '.h', '.hpp', '.rb', '.php', '.sh', '.ps1', '.toml', '.ini',
  '.conf', '.env'
])

export class SessionStore {
  getRootPath(customRoot?: string): string {
    return customRoot || join(app.getPath('home'), '.acnoryx')
  }

  async ensureRoot(customRoot?: string): Promise<string> {
    const root = this.getRootPath(customRoot)
    await mkdir(root, { recursive: true })
    return root
  }

  async listSessions(customRoot?: string): Promise<SessionSummary[]> {
    const root = await this.ensureRoot(customRoot)
    const entries = await readdir(root, { withFileTypes: true })
    const summaries: SessionSummary[] = []

    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const sessionFile = join(root, entry.name, '.acnoryx', 'session.json')
      if (!existsSync(sessionFile)) continue
      try {
        const parsed = JSON.parse(await readFile(sessionFile, 'utf8')) as SessionSummary
        summaries.push(parsed)
      } catch {
        // Ignore malformed legacy directories.
      }
    }

    return summaries.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  }

  async createSession(settings: AppSettings, customRoot?: string): Promise<SessionSummary> {
    const root = await this.ensureRoot(customRoot)
    const id = randomUUID()
    const sessionRoot = join(root, id)
    const now = new Date().toISOString()
    const summary: SessionSummary = {
      id,
      title: 'Autopilot Session',
      createdAt: now,
      updatedAt: now,
      language: settings.language,
      state: 'idle',
      rootPath: sessionRoot
    }

    await this.ensureSessionStructure(sessionRoot)
    await this.writeJson(join(sessionRoot, '.acnoryx', 'session.json'), summary)
    await this.writeJson(join(sessionRoot, '.acnoryx', 'settings.snapshot.json'), settings)
    await this.writeJson(join(sessionRoot, '.acnoryx', 'memory', 'shared', 'summary.json'), { updatedAt: now, value: '' })
    await this.writeJson(join(sessionRoot, '.acnoryx', 'memory', 'shared', 'facts.json'), { updatedAt: now, items: [] })
    await this.writeJson(join(sessionRoot, '.acnoryx', 'memory', 'shared', 'entities.json'), { updatedAt: now, items: [] })
    await this.writeJson(join(sessionRoot, '.acnoryx', 'memory', 'shared', 'decisions.json'), { updatedAt: now, items: [] })
    for (const role of [
      'human',
      'profile-1',
      'profile-2',
      'profile-3',
      'profile-4',
      'planner',
      'verification-agent',
      'browser-agent',
      'file-agent',
      'memory-agent',
      'retrieval-agent',
      'consensus-manager'
    ]) {
      await this.writeJson(join(sessionRoot, '.acnoryx', 'memory', 'agents', `${role}.json`), {
        role,
        updatedAt: now,
        lifecycle: 'created',
        notes: []
      })
    }
    await this.writeJson(join(sessionRoot, '.acnoryx', 'plans', 'active-plan.json'), null)
    await this.writeJson(join(sessionRoot, '.acnoryx', 'todos', 'active-todos.json'), [])
    await this.writeJson(join(sessionRoot, '.acnoryx', 'imports', 'attachments.json'), [])
    await this.writeJson(join(sessionRoot, '.acnoryx', 'imports', 'folders.json'), [])
    await this.writeJson(join(sessionRoot, '.acnoryx', 'context', 'budget.json'), {})
    await this.writeJson(join(sessionRoot, '.acnoryx', 'context', 'packing-decisions.json'), [])
    await this.writeJson(join(sessionRoot, '.acnoryx', 'app', 'ui-state.json'), {})
    await this.writeJson(join(sessionRoot, '.acnoryx', 'app', 'layout.json'), {
      mode: 'chat+browser+terminal',
      browserOpen: true,
      terminalOpen: true,
      compact: settings.compactUi
    })
    await this.writeJson(join(sessionRoot, '.acnoryx', 'browser', 'tabs.json'), [])
    await this.writeJson(join(sessionRoot, '.acnoryx', 'browser', 'current-page.json'), {})
    return summary
  }

  async loadSession(sessionId: string, customRoot?: string): Promise<SessionRecord | null> {
    const root = await this.ensureRoot(customRoot)
    const sessionRoot = join(root, sessionId)
    if (!existsSync(sessionRoot)) return null

    const summaryRaw = await this.readJson<SessionSummary | null>(join(sessionRoot, '.acnoryx', 'session.json'))
    if (!summaryRaw) return null
    const settingsSnapshot = (await this.readJson<AppSettings | null>(join(sessionRoot, '.acnoryx', 'settings.snapshot.json'))) ?? DEFAULT_SETTINGS
    const history = await this.readHistory(sessionRoot)
    const plan = await this.readJson<ExecutionPlan | null>(join(sessionRoot, '.acnoryx', 'plans', 'active-plan.json'))
    const todos = (await this.readJson<PlanItem[]>(join(sessionRoot, '.acnoryx', 'todos', 'active-todos.json'))) ?? []
    const attachments = (await this.readJson<AttachmentManifest[]>(join(sessionRoot, '.acnoryx', 'imports', 'attachments.json'))) ?? []
    const folderImports = (await this.readJson<FolderImportManifest[]>(join(sessionRoot, '.acnoryx', 'imports', 'folders.json'))) ?? []
    const browserTabs = (await this.readJson<BrowserTabState[]>(join(sessionRoot, '.acnoryx', 'browser', 'tabs.json'))) ?? []
    const elementPicks = await this.readElementPicks(sessionRoot)
    const caseState = await this.findLatestCaseState(sessionRoot)

    return {
      summary: summaryRaw as SessionSummary,
      settingsSnapshot,
      history,
      plan: plan || undefined,
      todos,
      caseState: caseState || undefined,
      attachments,
      folderImports,
      browserTabs,
      elementPicks
    }
  }

  async deleteSession(sessionId: string, customRoot?: string): Promise<boolean> {
    const root = await this.ensureRoot(customRoot)
    const sessionRoot = join(root, sessionId)
    if (!existsSync(sessionRoot)) return false
    await rm(sessionRoot, { recursive: true, force: true })
    return true
  }

  async appendHistoryMessage(
    sessionId: string,
    message: HistoryMessageRecord,
    customRoot?: string
  ): Promise<HistoryMessageRecord> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const historyDir = join(sessionRoot, '.acnoryx', 'history')
    await mkdir(historyDir, { recursive: true })

    const existing = (await readdir(historyDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => entry.name)
      .sort()
    const nextIndex = String(existing.length + 1).padStart(6, '0')
    await this.writeJson(join(historyDir, `${nextIndex}.${message.role}.json`), message)
    await this.updateSessionSummary(sessionId, { updatedAt: message.timestamp }, customRoot)
    return message
  }

  async updateSessionSummary(sessionId: string, updates: Partial<SessionSummary>, customRoot?: string): Promise<SessionSummary> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const sessionFile = join(sessionRoot, '.acnoryx', 'session.json')
    const current = await this.readJson<SessionSummary>(sessionFile)
    const next = { ...current, ...updates }
    await this.writeJson(sessionFile, next)
    return next
  }

  async savePlan(sessionId: string, plan: ExecutionPlan, customRoot?: string): Promise<ExecutionPlan> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const revisionDir = join(sessionRoot, '.acnoryx', 'plans', 'revisions')
    await mkdir(revisionDir, { recursive: true })
    await this.writeJson(join(sessionRoot, '.acnoryx', 'plans', 'active-plan.json'), plan)
    await this.writeJson(join(revisionDir, `plan-v${plan.revision}.json`), plan)
    await this.updateSessionSummary(sessionId, { updatedAt: new Date().toISOString() }, customRoot)
    return plan
  }

  async saveTodos(sessionId: string, todos: PlanItem[], customRoot?: string): Promise<PlanItem[]> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    await this.writeJson(join(sessionRoot, '.acnoryx', 'todos', 'active-todos.json'), todos)
    await this.appendJsonl(join(sessionRoot, '.acnoryx', 'todos', 'todo-events.jsonl'), {
      timestamp: new Date().toISOString(),
      items: todos
    })
    return todos
  }

  async createRun(sessionId: string, summary: string, customRoot?: string): Promise<{ runId: string; runPath: string }> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const runId = randomUUID()
    const runPath = join(sessionRoot, '.acnoryx', 'runs', runId)
    await mkdir(join(runPath, 'steps'), { recursive: true })
    await mkdir(join(runPath, 'tool-logs'), { recursive: true })
    await this.writeJson(join(runPath, 'run.json'), {
      id: runId,
      createdAt: new Date().toISOString(),
      summary
    })
    return { runId, runPath }
  }

  async appendRunStep(sessionId: string, runId: string, step: Record<string, unknown>, customRoot?: string): Promise<void> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const runPath = join(sessionRoot, '.acnoryx', 'runs', runId)
    const stepsDir = join(runPath, 'steps')
    const toolLogsDir = join(runPath, 'tool-logs')
    await mkdir(stepsDir, { recursive: true })
    await mkdir(toolLogsDir, { recursive: true })

    const existing = (await readdir(stepsDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => entry.name)
      .sort()
    const nextIndex = String(existing.length + 1).padStart(4, '0')
    const stepId = String(step.id || randomUUID())
    await this.writeJson(join(stepsDir, `${nextIndex}.${stepId}.json`), step)

    if (step.toolId) {
      await this.writeJson(join(toolLogsDir, `${nextIndex}.${String(step.toolId)}.json`), {
        stepId,
        toolId: step.toolId,
        workerId: step.workerId,
        title: step.title,
        summary: step.summary,
        detail: step.detail,
        artifacts: step.artifacts || [],
        createdAt: step.createdAt || new Date().toISOString()
      })
    }
  }

  async saveCaseState(sessionId: string, caseState: OrchestrationCase, customRoot?: string): Promise<OrchestrationCase> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const runPath = caseState.activeRunId
      ? join(sessionRoot, '.acnoryx', 'runs', caseState.activeRunId, 'run.json')
      : join(sessionRoot, '.acnoryx', 'app', 'ui-state.json')
    await this.writeJson(runPath, caseState)
    if (caseState.contextDecision) {
      await this.writeJson(join(sessionRoot, '.acnoryx', 'context', 'budget.json'), caseState.contextDecision)
      const packingPath = join(sessionRoot, '.acnoryx', 'context', 'packing-decisions.json')
      const existingPacking = await this.readJson<Array<Record<string, unknown>>>(packingPath)
      await this.writeJson(packingPath, [
        ...(existingPacking || []),
        {
          timestamp: caseState.updatedAt,
          state: caseState.contextDecision.state,
          reasons: caseState.contextDecision.reasons,
          modelId: caseState.contextDecision.modelId,
          sessionId,
          caseId: caseState.id
        }
      ].slice(-50))
    }
    if (caseState.contextPack) {
      await this.writeJson(join(sessionRoot, '.acnoryx', 'app', 'ui-state.json'), {
        caseId: caseState.id,
        contextPack: caseState.contextPack,
        updatedAt: caseState.updatedAt
      })
    }
    for (const worker of caseState.workers) {
      const assessment = caseState.consensus.assessments.find((entry) => entry.profileId === worker.id)
      await this.writeJson(join(sessionRoot, '.acnoryx', 'memory', 'agents', `${worker.id}.json`), {
        role: worker.id,
        label: worker.label,
        lifecycle: worker.lifecycle,
        currentTask: worker.currentTask,
        toolScope: worker.toolScope,
        updatedAt: worker.updatedAt,
        caseId: caseState.id,
        assessment: assessment || null,
        finalResponse: worker.id === 'human' ? caseState.finalResponse || null : undefined,
        state: caseState.state
      })
    }
    if (caseState.finalResponse) {
      await this.writeJson(join(sessionRoot, '.acnoryx', 'memory', 'shared', 'summary.json'), {
        updatedAt: caseState.updatedAt,
        value: caseState.finalResponse,
        caseId: caseState.id
      })
      const decisionsPath = join(sessionRoot, '.acnoryx', 'memory', 'shared', 'decisions.json')
      const decisions = await this.readJson<{ updatedAt: string; items: Array<Record<string, unknown>> }>(decisionsPath)
      await this.writeJson(decisionsPath, {
        updatedAt: caseState.updatedAt,
        items: [
          ...(decisions?.items || []),
          {
            caseId: caseState.id,
            title: caseState.title,
            consensus: caseState.consensus.agreed,
            state: caseState.state,
            updatedAt: caseState.updatedAt
          }
        ].slice(-50)
      })
    }
    await this.updateSessionSummary(sessionId, {
      updatedAt: caseState.updatedAt,
      state: caseState.state,
      title: caseState.title || 'Autopilot Session'
    }, customRoot)
    return caseState
  }

  async saveBrowserTabs(sessionId: string, tabs: BrowserTabState[], customRoot?: string): Promise<void> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    await this.writeJson(join(sessionRoot, '.acnoryx', 'browser', 'tabs.json'), tabs)
    const active = tabs[0] || null
    await this.writeJson(join(sessionRoot, '.acnoryx', 'browser', 'current-page.json'), active || {})
  }

  async saveElementPick(sessionId: string, pick: ElementPickRecord, customRoot?: string): Promise<ElementPickRecord> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const pickPath = join(sessionRoot, '.acnoryx', 'browser', 'element-picks', `${pick.id}.json`)
    await this.writeJson(pickPath, pick)
    return pick
  }

  async saveArtifact(sessionId: string, relativeDir: string, fileName: string, content: Buffer | string, customRoot?: string): Promise<string> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const targetDir = join(sessionRoot, '.acnoryx', 'artifacts', relativeDir)
    await mkdir(targetDir, { recursive: true })
    const targetPath = join(targetDir, fileName)
    await writeFile(targetPath, content)
    return targetPath
  }

  async importFileAttachments(
    sessionId: string,
    filePaths: string[],
    modelInfo: { provider: string; modelId: string; maxContextTokens?: number | null; supportsTools?: boolean; supportsVision?: boolean },
    customRoot?: string
  ): Promise<AttachmentManifest[]> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const importsDir = join(sessionRoot, 'workspace', 'imports', 'attachments')
    const extractedDir = join(sessionRoot, 'workspace', 'imports', 'extracted')
    await mkdir(importsDir, { recursive: true })
    await mkdir(extractedDir, { recursive: true })

    const capability = createCapabilityFromRuntime(modelInfo)
    const manifests = await this.readJson<AttachmentManifest[]>(join(sessionRoot, '.acnoryx', 'imports', 'attachments.json'))
    const newManifests: AttachmentManifest[] = []

    for (const filePath of filePaths) {
      const stats = await stat(filePath)
      if (!stats.isFile()) continue
      const id = randomUUID()
      const importedDir = join(importsDir, id)
      const importedPath = join(importedDir, basename(filePath))
      await mkdir(importedDir, { recursive: true })
      await copyFile(filePath, importedPath)

      const kind = this.detectAttachmentKind(filePath)
      const checksum = await this.hashFile(importedPath)
      const strategy = chooseAttachmentStrategy(capability, kind, stats.size)
      const manifest: AttachmentManifest = {
        attachmentId: id,
        originalName: basename(filePath),
        originalPath: filePath,
        importedPath,
        mimeType: this.mimeTypeForKind(kind),
        size: stats.size,
        checksum,
        sourceType: 'upload',
        ingestionStatus: strategy === 'reject' ? 'unsupported' : 'ready',
        preprocessingOutputs: [],
        modelDeliveryStrategy: strategy,
        tokenEstimate: Math.ceil(stats.size / 4),
        relevanceTags: [],
        kind
      }

      if (strategy === 'preprocess' && TEXT_EXTENSIONS.has(extname(filePath).toLowerCase())) {
        const content = await readFile(filePath, 'utf8')
        const extractedPath = join(extractedDir, `${id}.txt`)
        await writeFile(extractedPath, content, 'utf8')
        manifest.extractedTextPath = extractedPath
        manifest.preprocessingOutputs.push(extractedPath)
      }

      newManifests.push(manifest)
      await this.writeJson(join(sessionRoot, '.acnoryx', 'imports', 'manifests', `${id}.json`), manifest)
    }

    const merged = [...manifests, ...newManifests]
    await this.writeJson(join(sessionRoot, '.acnoryx', 'imports', 'attachments.json'), merged)
    return newManifests
  }

  async importFolderAttachment(
    sessionId: string,
    folderPath: string,
    modelInfo: { provider: string; modelId: string; maxContextTokens?: number | null; supportsTools?: boolean; supportsVision?: boolean },
    customRoot?: string
  ): Promise<FolderImportManifest> {
    const sessionRoot = join(await this.ensureRoot(customRoot), sessionId)
    const importId = randomUUID()
    const rootImportDir = join(sessionRoot, 'workspace', 'imports', 'folders', importId)
    const workingCopyPath = join(rootImportDir, 'working-copy')
    const treePath = join(rootImportDir, 'tree.json')
    const sourceManifestPath = join(rootImportDir, 'source-manifest.json')
    const manifestPath = join(sessionRoot, '.acnoryx', 'imports', 'manifests', `${importId}.json`)
    await mkdir(rootImportDir, { recursive: true })

    const scanResult = await this.scanFolderTree(folderPath)
    await cp(folderPath, workingCopyPath, {
      recursive: true,
      filter: (source) => {
        const name = basename(source)
        if (DEFAULT_IGNORE_NAMES.has(name)) return false
        return true
      }
    })

    await this.writeJson(treePath, scanResult.tree)
    await this.writeJson(sourceManifestPath, scanResult.manifest)

    const capability = createCapabilityFromRuntime(modelInfo)
    const folderManifest: FolderImportManifest = {
      importId,
      originalPath: folderPath,
      workingCopyPath,
      treePath,
      manifestPath,
      sourceManifestPath,
      projectType: scanResult.projectType,
      fileCount: scanResult.manifest.length,
      ignoredCount: scanResult.ignoredCount,
      topImportantFiles: scanResult.topImportantFiles,
      modelDeliveryStrategy: chooseAttachmentStrategy(capability, 'folder', 0),
      createdAt: new Date().toISOString()
    }

    const folders = await this.readJson<FolderImportManifest[]>(join(sessionRoot, '.acnoryx', 'imports', 'folders.json'))
    await this.writeJson(manifestPath, folderManifest)
    await this.writeJson(join(sessionRoot, '.acnoryx', 'imports', 'folders.json'), [...folders, folderManifest])
    await this.writeJson(join(sessionRoot, '.acnoryx', 'imports', 'tree-index', `${importId}.json`), scanResult.manifest)
    return folderManifest
  }

  private async scanFolderTree(folderPath: string): Promise<{
    tree: Record<string, unknown>
    manifest: Array<Record<string, unknown>>
    ignoredCount: number
    projectType: FolderImportManifest['projectType']
    topImportantFiles: string[]
  }> {
    const manifest: Array<Record<string, unknown>> = []
    let ignoredCount = 0

    const walk = async (currentPath: string, depth: number): Promise<Record<string, unknown>> => {
      const node = {
        name: basename(currentPath),
        path: currentPath,
        type: 'directory',
        children: [] as Record<string, unknown>[]
      }

      if (depth > 6) return node
      const entries = await readdir(currentPath, { withFileTypes: true })
      for (const entry of entries) {
        const entryPath = join(currentPath, entry.name)
        if (DEFAULT_IGNORE_NAMES.has(entry.name)) {
          ignoredCount += 1
          continue
        }
        if (entry.isDirectory()) {
          node.children.push(await walk(entryPath, depth + 1))
          continue
        }
        const fileStat = await stat(entryPath)
        if (fileStat.size > 10 * 1024 * 1024) {
          ignoredCount += 1
          continue
        }
        manifest.push({
          path: entryPath,
          relativePath: relative(folderPath, entryPath).replace(/\\/g, '/'),
          size: fileStat.size,
          kind: this.detectAttachmentKind(entryPath)
        })
        node.children.push({
          name: entry.name,
          path: entryPath,
          type: 'file'
        })
      }

      return node
    }

    const tree = await walk(folderPath, 0)
    const relativeFiles = manifest.map((entry) => String(entry.relativePath))
    const projectType = relativeFiles.some((file) => file === 'package.json' || file === 'tsconfig.json' || file.endsWith('.ts') || file.endsWith('.tsx'))
      ? 'code_project'
      : relativeFiles.some((file) => file.endsWith('.md'))
        ? 'docs_project'
        : manifest.length > 0
          ? 'mixed_content'
          : 'unknown'
    const topImportantFiles = relativeFiles
      .filter((file) => /(^package\.json$|^README\.md$|^tsconfig\.json$|src\/|app\/|main\.)/i.test(file))
      .slice(0, 8)

    return { tree, manifest, ignoredCount, projectType, topImportantFiles }
  }

  private async ensureSessionStructure(sessionRoot: string): Promise<void> {
    const directories = [
      'workspace',
      'workspace/imports/attachments',
      'workspace/imports/folders',
      'workspace/imports/extracted',
      'workspace/imports/working-copies',
      'workspace/imports/previews',
      '.acnoryx',
      '.acnoryx/history',
      '.acnoryx/memory/shared',
      '.acnoryx/memory/agents',
      '.acnoryx/plans/revisions',
      '.acnoryx/todos',
      '.acnoryx/runs',
      '.acnoryx/browser/element-picks',
      '.acnoryx/terminal/sessions',
      '.acnoryx/app',
      '.acnoryx/artifacts/screenshots',
      '.acnoryx/artifacts/exports',
      '.acnoryx/artifacts/generated',
      '.acnoryx/imports/manifests',
      '.acnoryx/imports/tree-index',
      '.acnoryx/imports/retrieval-cache',
      '.acnoryx/context'
    ]

    for (const dir of directories) {
      await mkdir(join(sessionRoot, dir), { recursive: true })
    }
  }

  private async readHistory(sessionRoot: string): Promise<HistoryMessageRecord[]> {
    const historyDir = join(sessionRoot, '.acnoryx', 'history')
    if (!existsSync(historyDir)) return []
    const entries = (await readdir(historyDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .sort((left, right) => left.name.localeCompare(right.name))

    const history: HistoryMessageRecord[] = []
    for (const entry of entries) {
      try {
        history.push(JSON.parse(await readFile(join(historyDir, entry.name), 'utf8')) as HistoryMessageRecord)
      } catch {
        // Ignore malformed history messages.
      }
    }
    return history
  }

  private async readElementPicks(sessionRoot: string): Promise<ElementPickRecord[]> {
    const dir = join(sessionRoot, '.acnoryx', 'browser', 'element-picks')
    if (!existsSync(dir)) return []
    const entries = (await readdir(dir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .sort((left, right) => left.name.localeCompare(right.name))

    const items: ElementPickRecord[] = []
    for (const entry of entries) {
      try {
        items.push(JSON.parse(await readFile(join(dir, entry.name), 'utf8')) as ElementPickRecord)
      } catch {
        // Ignore malformed element picks.
      }
    }
    return items
  }

  private async findLatestCaseState(sessionRoot: string): Promise<OrchestrationCase | null> {
    const runsDir = join(sessionRoot, '.acnoryx', 'runs')
    if (!existsSync(runsDir)) return null
    const entries = (await readdir(runsDir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .sort((left, right) => right.name.localeCompare(left.name))

    for (const entry of entries) {
      const runFile = join(runsDir, entry.name, 'run.json')
      if (!existsSync(runFile)) continue
      try {
        const parsed = JSON.parse(await readFile(runFile, 'utf8')) as OrchestrationCase
        if (parsed && parsed.id && parsed.state) return parsed
      } catch {
        // Ignore run summaries that are not case snapshots.
      }
    }

    return null
  }

  private async hashFile(filePath: string): Promise<string> {
    const content = await readFile(filePath)
    return createHash('sha256').update(content).digest('hex')
  }

  private detectAttachmentKind(pathValue: string): AttachmentKind {
    const extension = extname(pathValue).toLowerCase()
    if (['.txt'].includes(extension)) return 'plain_text'
    if (['.md'].includes(extension)) return 'markdown'
    if (['.json', '.yaml', '.yml', '.xml', '.toml'].includes(extension)) return 'structured_text'
    if (['.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.rs', '.java', '.php', '.rb', '.c', '.cpp', '.h', '.hpp', '.css', '.html', '.sh', '.ps1'].includes(extension)) return 'code'
    if (['.pdf'].includes(extension)) return 'pdf'
    if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'].includes(extension)) return 'image'
    if (['.csv', '.tsv'].includes(extension)) return 'csv'
    if (['.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx'].includes(extension)) return 'office'
    if (['.zip', '.tar', '.gz', '.rar'].includes(extension)) return 'archive'
    if (['.mp3', '.wav'].includes(extension)) return 'audio'
    if (['.mp4', '.mov', '.avi', '.mkv'].includes(extension)) return 'video'
    return TEXT_EXTENSIONS.has(extension) ? 'plain_text' : 'binary'
  }

  private mimeTypeForKind(kind: AttachmentKind): string {
    switch (kind) {
      case 'markdown':
        return 'text/markdown'
      case 'structured_text':
        return 'application/json'
      case 'code':
        return 'text/plain'
      case 'pdf':
        return 'application/pdf'
      case 'image':
        return 'image/*'
      case 'csv':
        return 'text/csv'
      case 'office':
        return 'application/octet-stream'
      case 'archive':
        return 'application/zip'
      case 'audio':
        return 'audio/*'
      case 'video':
        return 'video/*'
      case 'folder':
        return 'inode/directory'
      default:
        return 'text/plain'
    }
  }

  private async readJson<T>(filePath: string): Promise<T> {
    if (!existsSync(filePath)) return null as T
    return JSON.parse(await readFile(filePath, 'utf8')) as T
  }

  private async writeJson(filePath: string, value: unknown): Promise<void> {
    await mkdir(dirname(filePath), { recursive: true })
    await writeFile(filePath, JSON.stringify(value, null, 2), 'utf8')
  }

  private async appendJsonl(filePath: string, value: unknown): Promise<void> {
    const current = existsSync(filePath) ? await readFile(filePath, 'utf8') : ''
    const next = `${current}${JSON.stringify(value)}\n`
    await writeFile(filePath, next, 'utf8')
  }
}

export const sessionStore = new SessionStore()
