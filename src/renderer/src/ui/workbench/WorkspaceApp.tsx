import { useEffect, useMemo, useRef, useState } from 'react'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import {
  Bot,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderOpen,
  FolderPlus,
  FolderTree,
  Globe,
  Image as ImageIcon,
  Languages,
  Link2,
  LoaderCircle,
  MonitorSmartphone,
  Pause,
  Play,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Square,
  Terminal,
  Waypoints,
  X
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type {
  AppSettings,
  AttachmentManifest,
  BrowserTabState,
  ElementPickRecord,
  FolderImportManifest,
  HistoryMessageRecord,
  ModelCapability,
  OrchestrationCase,
  SessionRecord,
  SessionSummary,
  StreamStep
} from '@shared/contracts'
import { DEFAULT_SETTINGS, MAIN_PROFILE_DEFINITIONS } from '@shared/contracts'
import { createCapabilityFromRuntime, estimateContextBudget, validateModelCapability } from '@shared/modelRegistry'
import { fetchModelCapabilities, fetchModels, getDefaultUrl } from '@/utils/api'
import { runAutopilotCase } from '@/core/orchestrator/runAutopilotCase'
import { formatRelativeTimestamp, tLang } from '@/core/localize'
import { useWorkbenchStore } from '@/core/workbenchStore'
import { SessionSidebar } from './components/SessionSidebar'
import { OverviewPanel } from './components/OverviewPanel'
import { StepStream } from './components/StepStream'
import { ChatTimeline } from './components/ChatTimeline'
import { TodoPanel } from './components/TodoPanel'
import { AttachmentChip } from './components/AttachmentChip'
import { FolderCard } from './components/FolderCard'
import { ImportsPanel } from './components/ImportsPanel'
import { TerminalPanel } from './components/TerminalPanel'
import { BrowserPanel } from './components/BrowserPanel'
import { SettingsModal } from './components/SettingsModal'
import { SplashScreen } from './components/SplashScreen'
import { capabilityLabel, createMessage, extractFirstUrl, formatBytes, normalizeRequestTitle, providerLabel, statusLabel } from './helpers'
import styles from './WorkspaceApp.module.css'

type ModelListItem = {
  name: string
  capability: ModelCapability | null
}

function buildWorkspacePath(session: SessionRecord | null): string | null {
  return session ? `${session.summary.rootPath}\\workspace` : null
}

export function WorkspaceApp() {
  const { t, i18n } = useTranslation()
  const [showingSplash, setShowingSplash] = useState(true)
  const {
    settings,
    sessions,
    activeSession,
    activeSessionId,
    currentCase,
    steps,
    browserTabs,
    activeBrowserTabId,
    settingsOpen,
    loading,
    isRunning,
    setSettings,
    setSessions,
    setActiveSession,
    setActiveSessionId,
    setCurrentCase,
    setSteps,
    pushStep,
    setBrowserTabs,
    setActiveBrowserTabId,
    setSettingsOpen,
    setLoading,
    setRunning,
    upsertMessage,
    replacePlanAndTodos
  } = useWorkbenchStore()

  const [draftMessage, setDraftMessage] = useState('')
  const [pickedElement, setPickedElement] = useState<ElementPickRecord | null>(null)
  const [modelOptions, setModelOptions] = useState<ModelListItem[]>([])
  const [capability, setCapability] = useState<ModelCapability | null>(null)
  const [isPaused, setIsPaused] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [browserOpen, setBrowserOpen] = useState(false)
  const [terminalOpen, setTerminalOpen] = useState(false)
  const [ipcError, setIpcError] = useState<string | null>(null)
  const autopilotControlRef = useRef({ paused: false, stopped: false })
  const sidebarPanelRef = useRef<{ collapse?: () => void; expand?: () => void } | null>(null)

  const capabilityValidation = capability ? validateModelCapability(capability) : null
  const wt = (key: string) => tLang(`settings.ui.${key}`)

  // Auto-dismiss splash screen after 2 seconds
  useEffect(() => {
    const timer = setTimeout(() => setShowingSplash(false), 2000)
    return () => clearTimeout(timer)
  }, [])

  const loadSessionState = async (sessionId: string | null, rootPath?: string, snapshotSettings: AppSettings = settings) => {
    try {
      const summaries = await window.acnoryx.sessions.list(rootPath)
      let resolvedSessionId = sessionId
      if ((summaries as SessionSummary[]).length === 0) {
        const created = await window.acnoryx.sessions.create(snapshotSettings, rootPath)
        resolvedSessionId = (created as SessionSummary).id
      } else if (!resolvedSessionId) {
        resolvedSessionId = (summaries as SessionSummary[])[0].id
      }

      const nextSummaries = await window.acnoryx.sessions.list(rootPath) as SessionSummary[]
      const session = resolvedSessionId
        ? await window.acnoryx.sessions.load(resolvedSessionId, rootPath) as SessionRecord
        : null

      setSessions(nextSummaries)
      setActiveSessionId(resolvedSessionId || null)
      setActiveSession(session)
      setCurrentCase(session?.caseState || null)
      setSteps([])
      setPickedElement(session?.elementPicks.at(-1) || null)

      if (session) {
        const payload = await window.acnoryx.browser.getState(session.summary.id)
        const tabs = payload.tabs as BrowserTabState[]
        setBrowserTabs(tabs.length > 0 ? tabs : session.browserTabs)
        setActiveBrowserTabId((tabs[0] || session.browserTabs[0])?.id || null)
      } else {
        setBrowserTabs([])
        setActiveBrowserTabId(null)
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setIpcError(`IPC error: ${message}`)
      throw err
    }
  }

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        await loadSessionState(activeSessionId, settings.workspaceRootPath, settings)
      } catch (err) {
        console.error('[WorkspaceApp] Failed to load session state:', err)
        setIpcError(err instanceof Error ? err.message : String(err))
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [])

  useEffect(() => {
    if (i18n.language !== settings.language) {
      void i18n.changeLanguage(settings.language)
    }
    localStorage.setItem('acnoryx-lang', settings.language)
  }, [i18n, settings.language])

  useEffect(() => {
    const loadModelInfo = async () => {
      if (!settings.modelSelection.modelId) {
        setCapability(null)
      } else {
        try {
          const runtime = await fetchModelCapabilities(
            settings.modelSelection.baseUrl,
            settings.modelSelection.provider,
            settings.modelSelection.modelId
          )
          setCapability(createCapabilityFromRuntime({
            provider: settings.modelSelection.provider,
            modelId: settings.modelSelection.modelId,
            displayName: settings.modelSelection.modelId,
            maxContextTokens: runtime.contextLength || 0,
            supportsTools: runtime.supportsTools,
            supportsVision: runtime.supportsImages
          }))
        } catch {
          setCapability(null)
        }
      }

      try {
        const models = await fetchModels(settings.modelSelection.baseUrl, settings.modelSelection.provider)
        const enriched = await Promise.all(models.map(async (model) => {
          try {
            const runtime = await fetchModelCapabilities(
              settings.modelSelection.baseUrl,
              settings.modelSelection.provider,
              model.name
            )
            return {
              name: model.name,
              capability: createCapabilityFromRuntime({
                provider: settings.modelSelection.provider,
                modelId: model.name,
                displayName: model.name,
                maxContextTokens: runtime.contextLength || 0,
                supportsTools: runtime.supportsTools,
                supportsVision: runtime.supportsImages
              })
            }
          } catch {
            return { name: model.name, capability: null }
          }
        }))
        setModelOptions(enriched)
      } catch {
        setModelOptions([])
      }
    }

    void loadModelInfo()
  }, [settings.modelSelection.baseUrl, settings.modelSelection.modelId, settings.modelSelection.provider])

  const contextPressure = useMemo(() => {
    if (!capability || !activeSession) return null
    return estimateContextBudget({
      capability,
      messageChars: activeSession.history.map((item) => item.content).join('\n').length,
      attachmentTokens: activeSession.attachments.reduce((total, item) => total + item.tokenEstimate, 0),
      extraTokens: activeSession.folderImports.length * 240
    })
  }, [activeSession, capability])

  const submit = async () => {
    if (!activeSession || !draftMessage.trim() || !capability || !capabilityValidation?.valid) return

    setRunning(true)
    setIsPaused(false)
    setSteps([])
    autopilotControlRef.current.paused = false
    autopilotControlRef.current.stopped = false

    try {
      const request = draftMessage.trim()
      const userMessage = createMessage('user', request, settings.language)
      await window.acnoryx.sessions.appendMessage(activeSession.summary.id, userMessage, settings.workspaceRootPath)
      upsertMessage(userMessage)

      const run = await window.acnoryx.sessions.createRun(activeSession.summary.id, normalizeRequestTitle(request), settings.workspaceRootPath)
      const seedCase: OrchestrationCase = {
        id: currentCase?.id || crypto.randomUUID(),
        sessionId: activeSession.summary.id,
        title: normalizeRequestTitle(request),
        state: 'idle',
        createdAt: currentCase?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        userRequest: request,
        consensus: { agreed: 0, total: 4, assessments: [] },
        workers: currentCase?.workers || [],
        activeRunId: run.runId
      }

      setCurrentCase(seedCase)
      await window.acnoryx.sessions.saveCaseState(activeSession.summary.id, seedCase, settings.workspaceRootPath)

      const targetUrl = extractFirstUrl(request)
      const browserAction = targetUrl
        ? async () => {
            const existing = activeBrowserTabId && browserTabs.find((tab) => tab.id === activeBrowserTabId)
            const tab = existing
              ? await window.acnoryx.browser.navigate(activeSession.summary.id, existing.id, targetUrl)
              : await window.acnoryx.browser.openTab(activeSession.summary.id, targetUrl)
            const refreshed = await window.acnoryx.browser.getState(activeSession.summary.id)
            setBrowserTabs(refreshed.tabs as BrowserTabState[])
            setActiveBrowserTabId((tab as BrowserTabState).id)
            if (settings.browserAutoAttach) {
              const attached = await window.acnoryx.browser.attachPage(activeSession.summary.id, (tab as BrowserTabState).id)
              return {
                summary: `${attached.title} · ${attached.url}`,
                artifacts: [attached.screenshotPath, attached.htmlPath].filter(Boolean) as string[]
              }
            }
            return { summary: `${(tab as BrowserTabState).title} · ${(tab as BrowserTabState).url}`, artifacts: [] }
          }
        : undefined

      const result = await runAutopilotCase({
        session: activeSession,
        request,
        settings,
        capability,
        emitStep: (step) => {
          pushStep(step)
          void window.acnoryx.sessions.appendRunStep(activeSession.summary.id, run.runId, step, settings.workspaceRootPath)
        },
        updateCase: (caseState) => {
          setCurrentCase(caseState)
          void window.acnoryx.sessions.saveCaseState(activeSession.summary.id, caseState, settings.workspaceRootPath)
        },
        browserAction,
        control: {
          isPaused: () => autopilotControlRef.current.paused,
          isStopped: () => autopilotControlRef.current.stopped
        }
      })

      await window.acnoryx.sessions.savePlan(activeSession.summary.id, result.plan, settings.workspaceRootPath)
      await window.acnoryx.sessions.saveTodos(activeSession.summary.id, result.todos, settings.workspaceRootPath)
      replacePlanAndTodos(result.plan, result.todos)

      const assistantMessage = createMessage('assistant', result.finalMessage, settings.language, result.caseState.activeRunId)
      await window.acnoryx.sessions.appendMessage(activeSession.summary.id, assistantMessage, settings.workspaceRootPath)
      upsertMessage(assistantMessage)

      const refreshed = await window.acnoryx.sessions.load(activeSession.summary.id, settings.workspaceRootPath) as SessionRecord
      setActiveSession(refreshed)
      setCurrentCase(refreshed.caseState || result.caseState)
      setDraftMessage('')
    } finally {
      autopilotControlRef.current.paused = false
      autopilotControlRef.current.stopped = false
      setIsPaused(false)
      setRunning(false)
    }
  }

  const createSession = async () => {
    const created = await window.acnoryx.sessions.create(settings, settings.workspaceRootPath) as SessionSummary
    const full = await window.acnoryx.sessions.load(created.id, settings.workspaceRootPath) as SessionRecord
    setSessions([created, ...sessions])
    setActiveSessionId(created.id)
    setActiveSession(full)
    setCurrentCase(full.caseState || null)
    setBrowserTabs([])
    setActiveBrowserTabId(null)
    setSteps([])
    setPickedElement(null)
  }

  const selectSession = async (sessionId: string) => {
    setLoading(true)
    await loadSessionState(sessionId, settings.workspaceRootPath)
    setLoading(false)
  }

  const deleteSession = async (sessionId: string) => {
    const confirmed = window.confirm(
      tLang('workbench.deleteSessionConfirm')
    )
    if (!confirmed) return

    await window.acnoryx.sessions.delete(sessionId, settings.workspaceRootPath)
    const nextSessions = sessions.filter((session) => session.id !== sessionId)
    if (activeSessionId === sessionId) {
      setLoading(true)
      await loadSessionState(nextSessions[0]?.id || null, settings.workspaceRootPath)
      setLoading(false)
    } else {
      setSessions(nextSessions)
    }
  }

  const toggleSidebar = () => {
    if (sidebarCollapsed) {
      sidebarPanelRef.current?.expand?.()
      setSidebarCollapsed(false)
      return
    }
    sidebarPanelRef.current?.collapse?.()
    setSidebarCollapsed(true)
  }

  const attachFiles = async () => {
    if (!activeSession || !capability) return
    const files = await window.acnoryx.dialogs.selectFiles()
    if (files.length === 0) return
    const manifests = await window.acnoryx.imports.files(activeSession.summary.id, files, capability, settings.workspaceRootPath)
    const refreshed = await window.acnoryx.sessions.load(activeSession.summary.id, settings.workspaceRootPath) as SessionRecord
    setActiveSession(refreshed)
    const message = createMessage(
      'system',
      `${tLang(settings.language, 'Đã import file', 'Imported files')}: ${(manifests as AttachmentManifest[]).map((item) => item.originalName).join(', ')}`,
      settings.language
    )
    await window.acnoryx.sessions.appendMessage(activeSession.summary.id, message, settings.workspaceRootPath)
    upsertMessage(message)
  }

  const attachFolder = async () => {
    if (!activeSession || !capability) return
    const folderPath = await window.acnoryx.dialogs.selectFolder()
    if (!folderPath) return
    const manifest = await window.acnoryx.imports.folder(activeSession.summary.id, folderPath, capability, settings.workspaceRootPath) as FolderImportManifest
    const refreshed = await window.acnoryx.sessions.load(activeSession.summary.id, settings.workspaceRootPath) as SessionRecord
    setActiveSession(refreshed)
    const message = createMessage(
      'system',
      `${tLang(settings.language, 'Đã import folder', 'Imported folder')}: ${manifest.originalPath}`,
      settings.language
    )
    await window.acnoryx.sessions.appendMessage(activeSession.summary.id, message, settings.workspaceRootPath)
    upsertMessage(message)
  }

  const attachPickedElement = (pick: ElementPickRecord) => {
    setDraftMessage((current) => [
      current.trim(),
      '[debug element]',
      `selector: ${pick.selector}`,
      `url: ${pick.url}`,
      `text: ${pick.text}`,
      `screenshot: ${pick.screenshotPath || 'n/a'}`
    ].filter(Boolean).join('\n'))
  }

  if (showingSplash) {
    return <SplashScreen />
  }

  if (ipcError) {
    const reload = () => {
      setIpcError(null)
      setLoading(true)
      void loadSessionState(activeSessionId, settings.workspaceRootPath, settings).finally(() => setLoading(false))
    }
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        margin: 0,
        background: '#1a1a2e',
        color: '#e0e0e0',
        fontFamily: 'Inter, sans-serif',
        padding: '2rem',
        boxSizing: 'border-box'
      }}>
        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>⚠️</div>
        <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.5rem', fontWeight: 600 }}>IPC Communication Error</h1>
        <p style={{ opacity: 0.7, marginBottom: '1.5rem' }}>{ipcError}</p>
        <button onClick={reload} style={{
          padding: '0.75rem 1.5rem',
          background: '#4361ee',
          color: '#fff',
          border: 'none',
          borderRadius: '8px',
          cursor: 'pointer',
          fontSize: '0.9rem',
          fontWeight: 500,
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem'
        }}>
          🔄 Retry Connection
        </button>
      </div>
    )
  }

  if (loading) {
    return (
      <div className={styles.loadingScreen}>
        <LoaderCircle className={styles.spin} size={18} />
        <span>{tLang('workbench.loadingWorkspace')}</span>
      </div>
    )
  }

  return (
    <div className={styles.shell}>
      <PanelGroup direction="horizontal" className={styles.rootPanels}>
        <Panel
          ref={sidebarPanelRef}
          defaultSize={18}
          minSize={12}
          maxSize={24}
          collapsedSize={4}
          collapsible
          onCollapse={() => setSidebarCollapsed(true)}
          onExpand={() => setSidebarCollapsed(false)}
        >
          <SessionSidebar
            sessions={sessions}
            activeSessionId={activeSessionId}
            language={settings.language}
            collapsed={sidebarCollapsed}
            onCreate={() => void createSession()}
            onSelect={(sessionId) => void selectSession(sessionId)}
            onDelete={(sessionId) => void deleteSession(sessionId)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </Panel>
        <PanelResizeHandle className={styles.resizeHandle} />
        <Panel defaultSize={52} minSize={34}>
          <div className={styles.workspace}>
            <div className={styles.workspaceHeader}>
              <div className={styles.workspaceHeaderTitle}>
                <button className={styles.iconButton} type="button" onClick={toggleSidebar} title={tLang('workbench.toggleSidebar')}>
                  {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
                </button>
                <MonitorSmartphone size={14} />
                <span>{activeSession?.summary.title || 'Acnoryx'}</span>
              </div>
              <div className={styles.workspaceHeaderControls}>
                <button
                  className={styles.iconButton}
                  type="button"
                  onClick={() => setSettings({
                    ...settings,
                    language: settings.language === 'en' ? 'vi' : 'en'
                  })}
                  title={tLang('workbench.switchLanguage')}
                >
                  <Languages size={14} />
                </button>
                <button
                  className={styles.iconButton}
                  type="button"
                  disabled={!isRunning}
                  onClick={() => {
                    const nextPaused = !isPaused
                    autopilotControlRef.current.paused = nextPaused
                    setIsPaused(nextPaused)
                  }}
                >
                  {isPaused ? <Play size={14} /> : <Pause size={14} />}
                </button>
                <button
                  className={styles.iconButton}
                  type="button"
                  disabled={!isRunning}
                  onClick={() => {
                    autopilotControlRef.current.stopped = true
                    autopilotControlRef.current.paused = false
                    setIsPaused(false)
                  }}
                >
                  <Square size={14} />
                </button>
              </div>
            </div>

            <div className={styles.chatColumn}>
              <OverviewPanel
                session={activeSession}
                caseState={currentCase}
                capability={capability}
                language={settings.language}
              />

              <div className={styles.chatFlow}>
                <PanelGroup direction="vertical" className={styles.chatPanels}>
                  <Panel defaultSize={60} minSize={34}>
                    <ChatTimeline session={activeSession} steps={steps} language={settings.language} />
                  </Panel>
                  <PanelResizeHandle className={styles.resizeHandle} />
                  <Panel defaultSize={22} minSize={16}>
                    <TodoPanel session={activeSession} language={settings.language} />
                  </Panel>
                  <PanelResizeHandle className={styles.resizeHandle} />
                  <Panel defaultSize={18} minSize={12}>
                    <ImportsPanel
                      attachments={activeSession?.attachments || []}
                      folders={activeSession?.folderImports || []}
                      onOpenPath={(targetPath) => void window.acnoryx.system.openPath(targetPath)}
                    />
                  </Panel>
                </PanelGroup>

                {browserOpen ? (
                  <div className={styles.inlineDrawer}>
                    <BrowserPanel
                      session={activeSession}
                      language={settings.language}
                      pickedElement={pickedElement}
                      onPickSaved={setPickedElement}
                      onAttachElement={attachPickedElement}
                      surfaceVisible={!settingsOpen}
                    />
                  </div>
                ) : null}

                {terminalOpen ? (
                  <div className={styles.inlineDrawer}>
                    <TerminalPanel language={settings.language} workspacePath={buildWorkspacePath(activeSession)} />
                  </div>
                ) : null}

                <div className={styles.composer}>
                  <textarea
                    className={styles.composerInput}
                    placeholder={tLang('workbench.composerPlaceholder')}
                    value={draftMessage}
                    onChange={(event) => setDraftMessage(event.target.value)}
                  />
                  <div className={styles.composerFooter}>
                    <div className={styles.composerActions}>
                      <button className={styles.iconButton} onClick={() => void attachFiles()} type="button"><ImageIcon size={14} /></button>
                      <button className={styles.iconButton} onClick={() => void attachFolder()} type="button"><FolderPlus size={14} /></button>
                      <button
                        className={styles.iconButton}
                        type="button"
                        onClick={() => setBrowserOpen((current) => !current)}
                        title={browserOpen ? tLang(settings.language, 'Ẩn panel browser', 'Hide browser panel') : tLang(settings.language, 'Hiện panel browser', 'Show browser panel')}
                        aria-label={browserOpen ? tLang(settings.language, 'Ẩn panel browser', 'Hide browser panel') : tLang(settings.language, 'Hiện panel browser', 'Show browser panel')}
                      >
                        <Globe size={14} />
                      </button>
                      <button
                        className={styles.iconButton}
                        type="button"
                        onClick={() => setTerminalOpen((current) => !current)}
                        title={terminalOpen ? tLang(settings.language, 'Ẩn panel terminal', 'Hide terminal panel') : tLang(settings.language, 'Hiện panel terminal', 'Show terminal panel')}
                        aria-label={terminalOpen ? tLang(settings.language, 'Ẩn panel terminal', 'Hide terminal panel') : tLang(settings.language, 'Hiện panel terminal', 'Show terminal panel')}
                      >
                        <Terminal size={14} />
                      </button>
                    </div>
                    <button
                      className={styles.primaryButton}
                      onClick={() => void submit()}
                      type="button"
                      disabled={!draftMessage.trim() || !capabilityValidation?.valid || isRunning}
                    >
                      {isRunning ? <LoaderCircle className={styles.spin} size={14} /> : <Send size={14} />}
                      <span>{tLang('workbench.runAutopilot')}</span>
                    </button>
                  </div>
                  {contextPressure ? (
                    <div className={styles.contextPressure}>
                      <span>context {contextPressure.state}</span>
                      <span>{contextPressure.estimatedInputTokens}/{contextPressure.workingBudgetTokens}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </Panel>
      </PanelGroup>

      {settingsOpen ? (
        <SettingsModal
          settings={settings}
          capability={capability}
          models={modelOptions}
          onClose={() => setSettingsOpen(false)}
          onSave={(nextSettings) => {
            setSettings(nextSettings)
            setSettingsOpen(false)
            void loadSessionState(activeSessionId, nextSettings.workspaceRootPath, nextSettings)
          }}
        />
      ) : null}
    </div>
  )
}
