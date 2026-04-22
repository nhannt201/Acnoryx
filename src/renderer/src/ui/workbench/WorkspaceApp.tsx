import { useEffect, useMemo, useRef, useState } from 'react'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import {
  Bot,
  BrainCircuit,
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
  PanelLeft,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Square,
  Terminal,
  Waypoints
} from 'lucide-react'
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
import { fetchModelCapabilities, fetchModels } from '@/utils/api'
import { runAutopilotCase } from '@/core/orchestrator/runAutopilotCase'
import { formatRelativeTimestamp, tLang } from '@/core/localize'
import { useWorkbenchStore } from '@/core/workbenchStore'
import styles from './WorkspaceApp.module.css'

type ModelListItem = {
  name: string
  capability: ModelCapability | null
}

function buildWorkspacePath(session: SessionRecord | null): string | null {
  return session ? `${session.summary.rootPath}\\workspace` : null
}

function extractFirstUrl(text: string): string | null {
  return text.match(/https?:\/\/[^\s]+/i)?.[0] || null
}

function normalizeRequestTitle(input: string): string {
  return input.trim().replace(/\s+/g, ' ').slice(0, 64) || 'Autopilot Session'
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function createMessage(
  role: 'user' | 'assistant' | 'system',
  content: string,
  language: AppSettings['language'],
  relatedRunId?: string
): HistoryMessageRecord {
  return {
    id: crypto.randomUUID(),
    role,
    timestamp: new Date().toISOString(),
    content,
    attachments: [],
    language,
    relatedRunId
  }
}

function statusLabel(language: AppSettings['language'], status: StreamStep['status']): string {
  if (language === 'vi') {
    if (status === 'running') return 'dang chay'
    if (status === 'done') return 'xong'
    if (status === 'failed') return 'loi'
    if (status === 'retrying') return 'thu lai'
    return 'cho'
  }
  if (status === 'running') return 'running'
  if (status === 'done') return 'done'
  if (status === 'failed') return 'failed'
  if (status === 'retrying') return 'retrying'
  return 'pending'
}

function stepIcon(step: StreamStep) {
  if (step.workerId === 'human') return <Bot size={14} />
  if (step.workerId.includes('profile')) return <BrainCircuit size={14} />
  if (step.workerId.includes('browser')) return <Globe size={14} />
  if (step.workerId.includes('file')) return <FolderPlus size={14} />
  if (step.workerId.includes('verification')) return <ShieldCheck size={14} />
  return <Waypoints size={14} />
}

function capabilityLabel(capability: ModelCapability | null): string {
  if (!capability) return 'unknown'
  if (capability.status === 'recommended') return 'recommended'
  if (capability.status === 'limited') return 'limited'
  return 'unsupported'
}

function SessionSidebar({
  sessions,
  activeSessionId,
  language,
  onCreate,
  onSelect,
  onOpenSettings
}: {
  sessions: SessionSummary[]
  activeSessionId: string | null
  language: AppSettings['language']
  onCreate: () => void
  onSelect: (sessionId: string) => void
  onOpenSettings: () => void
}) {
  return (
    <aside className={styles.sidebar}>
      <div className={styles.sidebarTop}>
        <button className={styles.logoButton} type="button">
          <PanelLeft size={14} />
          <span>Acnoryx</span>
        </button>
        <button className={styles.iconButton} onClick={onOpenSettings} type="button">
          <Settings2 size={14} />
        </button>
      </div>
      <button className={styles.primaryButton} onClick={onCreate} type="button">
        <Plus size={14} />
        <span>{tLang(language, 'Phien moi', 'New session')}</span>
      </button>
      <div className={styles.sessionList}>
        {sessions.map((session) => (
          <button
            key={session.id}
            className={`${styles.sessionItem} ${activeSessionId === session.id ? styles.sessionItemActive : ''}`}
            type="button"
            onClick={() => onSelect(session.id)}
          >
            <div className={styles.sessionItemTitle}>{session.title}</div>
            <div className={styles.sessionItemMeta}>
              <span>{formatRelativeTimestamp(session.updatedAt, language)}</span>
              <span>{session.state}</span>
            </div>
          </button>
        ))}
      </div>
    </aside>
  )
}

function OverviewPanel({
  session,
  caseState,
  capability,
  language
}: {
  session: SessionRecord | null
  caseState: OrchestrationCase | null
  capability: ModelCapability | null
  language: AppSettings['language']
}) {
  const validation = capability ? validateModelCapability(capability) : null
  const consensus = caseState?.consensus
  const activeWorkers = caseState?.workers.filter((worker) =>
    ['assigned', 'running', 'waiting', 'blocked'].includes(worker.lifecycle)
  ) || []

  return (
    <div className={styles.overviewCard}>
      <div className={styles.overviewRow}>
        <div className={styles.overviewTitle}>
          <Bot size={14} />
          <span>Human</span>
        </div>
        <div className={styles.overviewPill}>{caseState?.state || session?.summary.state || 'idle'}</div>
      </div>

      <div className={styles.profileGrid}>
        {MAIN_PROFILE_DEFINITIONS.map((profile) => {
          const assessment = consensus?.assessments.find((item) => item.profileId === profile.id)
          const label = session?.settingsSnapshot.profileDisplayNames[profile.id] || profile.defaultLabel
          return (
            <div key={profile.id} className={styles.profileChip}>
              <div className={styles.profileChipHeader}>
                <span>{label}</span>
                <strong>{assessment ? `${Math.round(assessment.confidence * 100)}%` : '--'}</strong>
              </div>
              <div className={styles.profileChipMeta}>
                {assessment ? (assessment.agreed ? 'agreed' : 'review') : profile.style}
              </div>
            </div>
          )
        })}
      </div>

      <div className={styles.overviewGrid}>
        <div>
          <div className={styles.overviewLabel}>{tLang(language, 'Dong thuan', 'Consensus')}</div>
          <div className={styles.overviewValue}>{consensus ? `${consensus.agreed}/${consensus.total}` : '0/4'}</div>
        </div>
        <div>
          <div className={styles.overviewLabel}>{tLang(language, 'Model', 'Model')}</div>
          <div className={styles.overviewValue}>{capability?.displayName || '--'}</div>
        </div>
        <div>
          <div className={styles.overviewLabel}>{tLang(language, 'Budget', 'Budget')}</div>
          <div className={styles.overviewValue}>{caseState?.contextDecision?.state || '--'}</div>
        </div>
      </div>

      <div className={styles.contextSummary}>
        <div className={styles.overviewLabel}>{tLang(language, 'Active workers', 'Active workers')}</div>
        <div className={styles.attachmentRow}>
          {activeWorkers.length === 0 ? <span className={styles.attachmentChip}>{tLang(language, 'Khong co', 'None')}</span> : null}
          {activeWorkers.map((worker) => (
            <span key={worker.id} className={styles.attachmentChip}>
              {worker.label} · {worker.lifecycle}
            </span>
          ))}
        </div>
      </div>

      {caseState?.contextPack ? (
        <div className={styles.validationBox}>
          <div className={styles.validationLine}>
            pack: {caseState.contextPack.mode} · latest {caseState.contextPack.latestMessageCount}
          </div>
          <div className={styles.validationLine}>
            todos: {caseState.contextPack.includedTodoIds.length} · attachments: {caseState.contextPack.includedAttachmentIds.length} · folders: {caseState.contextPack.includedFolderImportIds.length}
          </div>
        </div>
      ) : null}

      {validation?.warnings.length || validation?.errors.length ? (
        <div className={styles.validationBox}>
          {validation.errors.map((error) => (
            <div key={error} className={styles.validationLine}>{error}</div>
          ))}
          {validation.warnings.map((warning) => (
            <div key={warning} className={styles.validationLine}>{warning}</div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function StepStream({ steps, language }: { steps: StreamStep[]; language: AppSettings['language'] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  return (
    <div className={styles.stepStream}>
      {steps.map((step) => {
        const expanded = expandedId === step.id
        return (
          <div key={step.id} className={styles.stepItem}>
            <button className={styles.stepSummary} type="button" onClick={() => setExpandedId(expanded ? null : step.id)}>
              <span className={styles.stepIcon}>{stepIcon(step)}</span>
              <span className={styles.stepText}>{step.summary}</span>
              <span className={styles.stepStatus}>{statusLabel(language, step.status)}</span>
              <span className={styles.stepArrow}>{expanded ? '▾' : '▸'}</span>
            </button>
            {expanded ? (
              <div className={styles.stepDetail}>
                <div className={styles.stepTitle}>{step.title}</div>
                {step.detail ? <pre className={styles.stepDetailText}>{step.detail}</pre> : null}
                {step.artifacts?.length ? (
                  <div className={styles.artifactList}>
                    {step.artifacts.map((artifact) => (
                      <span key={artifact} className={styles.artifactChip}>{artifact}</span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

function ChatTimeline({
  session,
  steps,
  language
}: {
  session: SessionRecord | null
  steps: StreamStep[]
  language: AppSettings['language']
}) {
  return (
    <div className={styles.timeline}>
      {session?.history.map((message) => (
        <div key={message.id} className={`${styles.message} ${message.role === 'user' ? styles.messageUser : styles.messageAssistant}`}>
          <div className={styles.messageRole}>{message.role}</div>
          <div className={styles.messageBody}>{message.content}</div>
          <div className={styles.messageMeta}>{formatRelativeTimestamp(message.timestamp, language)}</div>
        </div>
      ))}
      {steps.length > 0 ? <StepStream steps={steps} language={language} /> : null}
    </div>
  )
}

function TodoPanel({ session, language }: { session: SessionRecord | null; language: AppSettings['language'] }) {
  return (
    <div className={styles.todoPanel}>
      <div className={styles.panelHeader}>{tLang(language, 'Plan / Todo', 'Plan / Todo')}</div>
      {session?.todos.length ? (
        session.todos.map((item) => (
          <div key={item.id} className={styles.todoItem}>
            <div className={styles.todoTitle}>{item.title}</div>
            <div className={styles.todoMeta}>
              <span>{item.ownerAgent}</span>
              <span>{item.status}</span>
            </div>
            {item.outputLinks.length ? (
              <div className={styles.artifactList}>
                {item.outputLinks.map((link) => (
                  <span key={link} className={styles.artifactChip}>{link}</span>
                ))}
              </div>
            ) : null}
          </div>
        ))
      ) : (
        <div className={styles.emptyHint}>{tLang(language, 'Chua co plan active.', 'No active plan yet.')}</div>
      )}
    </div>
  )
}

function AttachmentChip({
  attachment
}: {
  attachment: AttachmentManifest
}) {
  return (
    <span className={styles.attachmentChip}>
      {attachment.originalName} · {attachment.kind} · {formatBytes(attachment.size)} · {attachment.modelDeliveryStrategy} · {attachment.ingestionStatus}
    </span>
  )
}

function FolderCard({
  folder,
  onOpenPath
}: {
  folder: FolderImportManifest
  onOpenPath: (targetPath: string) => void
}) {
  return (
    <div className={styles.folderCard}>
      <div className={styles.folderCardHeader}>
        <div className={styles.folderCardTitle}>
          <FolderTree size={14} />
          <span>{folder.projectType}</span>
        </div>
        <span className={styles.attachmentChip}>indexed</span>
      </div>
      <div className={styles.folderCardMeta}>
        <span>{folder.fileCount} files</span>
        <span>{folder.ignoredCount} ignored</span>
      </div>
      <div className={styles.folderCardList}>
        {folder.topImportantFiles.length > 0 ? folder.topImportantFiles.slice(0, 4).map((file) => (
          <span key={file} className={styles.artifactChip}>{file}</span>
        )) : <span className={styles.emptyHint}>No priority files yet.</span>}
      </div>
      <div className={styles.folderCardActions}>
        <button className={styles.secondaryButton} type="button" onClick={() => onOpenPath(folder.workingCopyPath)}>
          <FolderOpen size={14} />
          <span>Working copy</span>
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => onOpenPath(folder.manifestPath)}>
          <Link2 size={14} />
          <span>Manifest</span>
        </button>
      </div>
    </div>
  )
}

function ImportsPanel({
  attachments,
  folders,
  onOpenPath
}: {
  attachments: AttachmentManifest[]
  folders: FolderImportManifest[]
  onOpenPath: (targetPath: string) => void
}) {
  return (
    <div className={styles.importsPanel}>
      <div className={styles.panelHeader}>Imports</div>
      <div className={styles.attachmentRow}>
        {attachments.map((attachment) => (
          <AttachmentChip key={attachment.attachmentId} attachment={attachment} />
        ))}
        {attachments.length === 0 ? <span className={styles.emptyHint}>No attachments yet.</span> : null}
      </div>
      {folders.length ? (
        <div className={styles.folderGrid}>
          {folders.map((folder) => (
            <FolderCard key={folder.importId} folder={folder} onOpenPath={onOpenPath} />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function TerminalPanel({
  language,
  workspacePath
}: {
  language: AppSettings['language']
  workspacePath: string | null
}) {
  const terminalEntries = useWorkbenchStore((state) => state.terminalEntries)
  const [command, setCommand] = useState('')
  const [running, setRunning] = useState(false)

  const runCommand = async () => {
    if (!workspacePath || !command.trim()) return
    const entryId = crypto.randomUUID()
    const createdAt = new Date().toISOString()
    useWorkbenchStore.setState((state) => ({
      terminalEntries: [
        {
          id: entryId,
          command: command.trim(),
          output: '',
          status: 'running',
          createdAt
        },
        ...state.terminalEntries
      ]
    }))

    setRunning(true)
    const result = await window.acnoryx.terminal.runCommand(workspacePath, command.trim())
    useWorkbenchStore.setState((state) => ({
      terminalEntries: state.terminalEntries.map((entry) =>
        entry.id === entryId
          ? {
              ...entry,
              output: result.output,
              status: result.success ? 'done' : 'failed'
            }
          : entry
      )
    }))
    setRunning(false)
    setCommand('')
  }

  return (
    <div className={styles.terminalPanel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitle}>
          <Terminal size={14} />
          <span>{tLang(language, 'Terminal', 'Terminal')}</span>
        </div>
      </div>

      <div className={styles.terminalComposer}>
        <input
          className={styles.inlineInput}
          placeholder={tLang(language, 'Chay lenh trong working copy', 'Run a command in the working copy')}
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void runCommand()
          }}
        />
        <button className={styles.iconButton} onClick={() => void runCommand()} type="button" disabled={running || !workspacePath}>
          {running ? <LoaderCircle size={14} className={styles.spin} /> : <Play size={14} />}
        </button>
      </div>

      <div className={styles.terminalOutput}>
        {terminalEntries.length === 0 ? <div className={styles.emptyHint}>{tLang(language, 'Chua co terminal run.', 'No terminal runs yet.')}</div> : null}
        {terminalEntries.map((entry) => (
          <div key={entry.id} className={styles.terminalEntry}>
            <div className={styles.terminalEntryHeader}>
              <div>
                <div className={styles.terminalCommand}>{entry.command}</div>
                <div className={styles.terminalMeta}>{formatRelativeTimestamp(entry.createdAt, language)} · {entry.status}</div>
              </div>
              <button className={styles.iconButton} type="button" onClick={() => void navigator.clipboard.writeText(entry.output || entry.command)}>
                <Copy size={14} />
              </button>
            </div>
            <pre className={styles.terminalText}>{entry.output || entry.status}</pre>
          </div>
        ))}
      </div>
    </div>
  )
}

function BrowserPanel({
  session,
  language,
  pickedElement,
  onPickSaved,
  onAttachElement,
  surfaceVisible
}: {
  session: SessionRecord | null
  language: AppSettings['language']
  pickedElement: ElementPickRecord | null
  onPickSaved: (pick: ElementPickRecord) => void
  onAttachElement: (pick: ElementPickRecord) => void
  surfaceVisible: boolean
}) {
  const browserTabs = useWorkbenchStore((state) => state.browserTabs)
  const activeBrowserTabId = useWorkbenchStore((state) => state.activeBrowserTabId)
  const setBrowserTabs = useWorkbenchStore((state) => state.setBrowserTabs)
  const setActiveBrowserTabId = useWorkbenchStore((state) => state.setActiveBrowserTabId)
  const [address, setAddress] = useState('')
  const [picking, setPicking] = useState(false)
  const hostRef = useRef<HTMLDivElement | null>(null)

  const activeTab = browserTabs.find((tab) => tab.id === activeBrowserTabId) || browserTabs[0]

  useEffect(() => {
    if (activeTab) setAddress(activeTab.url)
  }, [activeTab?.url])

  useEffect(() => {
    if (!session) return

    const syncState = async () => {
      const payload = await window.acnoryx.browser.getState(session.summary.id)
      const tabs = payload.tabs as BrowserTabState[]
      setBrowserTabs(tabs)
      if (!activeBrowserTabId && tabs[0]) {
        setActiveBrowserTabId(tabs[0].id)
      }
    }

    void syncState()
    const cleanup = window.acnoryx.browser.onStateChanged((payload) => {
      if (payload.sessionId === session.summary.id) {
        const tabs = payload.tabs as BrowserTabState[]
        setBrowserTabs(tabs)
        if (!activeBrowserTabId && tabs[0]) {
          setActiveBrowserTabId(tabs[0].id)
        }
      }
    })

    return cleanup
  }, [activeBrowserTabId, session, setActiveBrowserTabId, setBrowserTabs])

  useEffect(() => {
    if (!session || !activeTab || !surfaceVisible || !hostRef.current) {
      void window.acnoryx.browser.hideHost()
      return
    }

    const syncHost = () => {
      if (!hostRef.current) return
      const rect = hostRef.current.getBoundingClientRect()
      if (rect.width < 10 || rect.height < 10) return
      void window.acnoryx.browser.syncHost(session.summary.id, activeTab.id, {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      })
    }

    syncHost()
    const observer = new ResizeObserver(syncHost)
    observer.observe(hostRef.current)
    window.addEventListener('resize', syncHost)
    const timer = window.setTimeout(syncHost, 120)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncHost)
      window.clearTimeout(timer)
      void window.acnoryx.browser.hideHost()
    }
  }, [activeTab?.id, session?.summary.id, surfaceVisible])

  const navigate = async () => {
    if (!session || !address.trim()) return
    if (activeTab) {
      await window.acnoryx.browser.navigate(session.summary.id, activeTab.id, address.trim())
      return
    }
    const nextTab = await window.acnoryx.browser.openTab(session.summary.id, address.trim()) as BrowserTabState
    setActiveBrowserTabId(nextTab.id)
  }

  const attachPage = async () => {
    if (!session || !activeTab) return
    const page = await window.acnoryx.browser.attachPage(session.summary.id, activeTab.id)
    const message = createMessage(
      'system',
      `${tLang(language, 'Da dinh kem page', 'Attached page')}: ${page.url}
${page.textPreview}`,
      language
    )
    await window.acnoryx.sessions.appendMessage(session.summary.id, message, session.settingsSnapshot.workspaceRootPath)
    useWorkbenchStore.getState().upsertMessage(message)
  }

  const captureScreenshot = async (fullPage = false) => {
    if (!session || !activeTab) return
    const screenshotPath = await window.acnoryx.browser.screenshot(session.summary.id, activeTab.id, fullPage)
    const message = createMessage(
      'system',
      `${tLang(language, 'Da chup screenshot', 'Captured screenshot')}: ${screenshotPath}`,
      language
    )
    await window.acnoryx.sessions.appendMessage(session.summary.id, message, session.settingsSnapshot.workspaceRootPath)
    useWorkbenchStore.getState().upsertMessage(message)
  }

  const pickLiveElement = async () => {
    if (!session || !activeTab) return
    setPicking(true)
    try {
      const pick = await window.acnoryx.browser.pickElement(
        session.summary.id,
        activeTab.id,
        session.settingsSnapshot.workspaceRootPath
      )
      onPickSaved(pick)
    } finally {
      setPicking(false)
    }
  }

  return (
    <div className={styles.browserPanel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitle}>
          <Globe size={14} />
          <span>{activeTab?.title || 'Browser'}</span>
        </div>
        <div className={styles.panelMeta}>{activeTab?.loading ? 'loading' : activeTab?.url || 'idle'}</div>
      </div>

      <div className={styles.browserToolbar}>
        <input
          className={styles.inlineInput}
          placeholder="https://"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void navigate()
          }}
        />
        <button className={styles.secondaryButton} type="button" onClick={() => void navigate()}>
          Go
        </button>
        <button className={styles.iconButton} type="button" onClick={() => session && activeTab && void window.acnoryx.browser.back(session.summary.id, activeTab.id)} disabled={!activeTab?.canGoBack}>
          Back
        </button>
        <button className={styles.iconButton} type="button" onClick={() => session && activeTab && void window.acnoryx.browser.forward(session.summary.id, activeTab.id)} disabled={!activeTab?.canGoForward}>
          Next
        </button>
        <button className={styles.iconButton} type="button" onClick={() => session && activeTab && void window.acnoryx.browser.reload(session.summary.id, activeTab.id)} disabled={!activeTab}>
          Reload
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => void pickLiveElement()} disabled={!activeTab || picking}>
          <Search size={14} />
          <span>{picking ? 'Picking...' : 'Pick element'}</span>
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => void captureScreenshot(false)} disabled={!activeTab}>
          <ImageIcon size={14} />
          <span>Shot</span>
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => void captureScreenshot(true)} disabled={!activeTab}>
          <ImageIcon size={14} />
          <span>Full</span>
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => void attachPage()} disabled={!activeTab}>
          <Link2 size={14} />
          <span>Attach</span>
        </button>
      </div>

      <div className={styles.browserTabs}>
        {browserTabs.map((tab) => (
          <button
            key={tab.id}
            className={`${styles.browserTab} ${tab.id === activeTab?.id ? styles.browserTabActive : ''}`}
            type="button"
            onClick={() => setActiveBrowserTabId(tab.id)}
          >
            {tab.title || tab.url}
          </button>
        ))}
      </div>

      <div ref={hostRef} className={styles.browserViewport}>
        {!activeTab ? (
          <div className={styles.browserEmpty}>
            {tLang(language, 'Chua co browser tab. Mo mot URL de browser agent bat dau.', 'No browser tab yet. Open a URL to let the browser agent begin.')}
          </div>
        ) : !surfaceVisible ? (
          <div className={styles.browserPickHint}>Browser surface hidden while settings are open.</div>
        ) : (
          <div className={styles.browserHostHint}>
            <span>{activeTab.loading ? 'Loading live page...' : 'Live browser attached to this panel.'}</span>
            <span>{activeTab.url}</span>
          </div>
        )}
      </div>

      {activeTab ? (
        <div className={styles.browserDebugCard}>
          <div className={styles.browserDebugRow}>
            <span>URL</span>
            <strong>{activeTab.url}</strong>
          </div>
          <div className={styles.browserDebugRow}>
            <span>History</span>
            <strong>{(activeTab.historyIndex || 0) + 1}/{activeTab.historyCount || 1}</strong>
          </div>
          <div className={styles.browserDebugRow}>
            <span>Viewport</span>
            <strong>{activeTab.viewport ? `${activeTab.viewport.width}x${activeTab.viewport.height}` : '--'}</strong>
          </div>
          {activeTab.lastScreenshotPath ? (
            <div className={styles.browserDebugRow}>
              <span>Last shot</span>
              <button className={styles.secondaryButton} type="button" onClick={() => void window.acnoryx.system.openPath(activeTab.lastScreenshotPath!)}>
                Open
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {pickedElement ? (
        <div className={styles.pickCard}>
          <div className={styles.pickCardHeader}>
            <div className={styles.pickCardTitle}>{pickedElement.tagName} · {pickedElement.selector || pickedElement.xpath || 'unknown selector'}</div>
            <button className={styles.iconButton} type="button" onClick={() => void navigator.clipboard.writeText(pickedElement.selector || pickedElement.xpath || '')}>
              <Copy size={14} />
            </button>
          </div>
          <div className={styles.pickCardText}>{pickedElement.text || 'No text captured.'}</div>
          <div className={styles.artifactList}>
            <span className={styles.artifactChip}>{pickedElement.url}</span>
            {pickedElement.xpath ? <span className={styles.artifactChip}>{pickedElement.xpath}</span> : null}
            {Object.entries(pickedElement.attributes).map(([key, value]) => (
              <span key={key} className={styles.artifactChip}>{key}={value}</span>
            ))}
          </div>
          <div className={styles.pickCardActions}>
            <button className={styles.secondaryButton} type="button" onClick={() => onAttachElement(pickedElement)}>
              Attach to chat
            </button>
            {pickedElement.screenshotPath ? (
              <button className={styles.secondaryButton} type="button" onClick={() => void window.acnoryx.system.openPath(pickedElement.screenshotPath!)}>
                Open shot
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function SettingsModal({
  settings,
  capability,
  models,
  onClose,
  onSave
}: {
  settings: AppSettings
  capability: ModelCapability | null
  models: ModelListItem[]
  onClose: () => void
  onSave: (settings: AppSettings) => void
}) {
  const [draft, setDraft] = useState<AppSettings>(settings)

  const selectedCapability = useMemo(() => {
    const fromList = models.find((model) => model.name === draft.modelSelection.modelId)?.capability || null
    return fromList || capability
  }, [capability, draft.modelSelection.modelId, models])

  const validation = selectedCapability ? validateModelCapability(selectedCapability) : null
  const saveDisabled = !selectedCapability || !validation?.valid

  return (
    <div className={styles.modalBackdrop}>
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <div className={styles.panelTitle}>
            <Settings2 size={14} />
            <span>Settings</span>
          </div>
          <button className={styles.iconButton} onClick={onClose} type="button">
            <Square size={12} />
          </button>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.sectionTitle}>Interface</div>
          <div className={styles.settingsGrid}>
            <label className={styles.field}>
              <span>Language output</span>
              <select value={draft.language} onChange={(event) => setDraft({ ...draft, language: event.target.value as AppSettings['language'] })}>
                <option value="vi">Vietnamese</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.compactUi} onChange={(event) => setDraft({ ...draft, compactUi: event.target.checked })} />
              <span>Compact UI</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.autopilotDefault} onChange={(event) => setDraft({ ...draft, autopilotDefault: event.target.checked })} />
              <span>Autopilot default on</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.fullAccessDefault} onChange={(event) => setDraft({ ...draft, fullAccessDefault: event.target.checked })} />
              <span>Full access default</span>
            </label>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.sectionTitle}>Model</div>
          <div className={styles.settingsGrid}>
            <label className={styles.field}>
              <span>Provider</span>
              <select
                value={draft.modelSelection.provider}
                onChange={(event) => setDraft({
                  ...draft,
                  modelSelection: {
                    ...draft.modelSelection,
                    provider: event.target.value as AppSettings['modelSelection']['provider']
                  }
                })}
              >
                <option value="ollama">Ollama</option>
                <option value="lmstudio">LM Studio</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>Base URL</span>
              <input
                value={draft.modelSelection.baseUrl}
                onChange={(event) => setDraft({
                  ...draft,
                  modelSelection: {
                    ...draft.modelSelection,
                    baseUrl: event.target.value
                  }
                })}
              />
            </label>
            <label className={styles.field}>
              <span>Model</span>
              <select
                value={draft.modelSelection.modelId}
                onChange={(event) => setDraft({
                  ...draft,
                  modelSelection: {
                    ...draft.modelSelection,
                    modelId: event.target.value
                  }
                })}
              >
                <option value="">Select a model</option>
                {models.map((model) => (
                  <option
                    key={model.name}
                    value={model.name}
                    disabled={model.capability?.status === 'unsupported'}
                  >
                    {model.name} · {capabilityLabel(model.capability)} · {model.capability?.maxContextTokens || 0} ctx · tools {model.capability?.supportsToolUse ? 'yes' : 'no'} · files {model.capability?.supportsNativeFileAttachments ? 'native' : 'preprocess'} · vision {model.capability?.supportsVision ? 'yes' : 'no'}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.sectionTitle}>Browser + Runtime</div>
          <div className={styles.settingsGrid}>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.browserAutoAttach} onChange={(event) => setDraft({ ...draft, browserAutoAttach: event.target.checked })} />
              <span>Auto-attach current page after browser tasks</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.browserFullPageScreenshot} onChange={(event) => setDraft({ ...draft, browserFullPageScreenshot: event.target.checked })} />
              <span>Prefer full-page screenshots</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.browserConsoleCapture} onChange={(event) => setDraft({ ...draft, browserConsoleCapture: event.target.checked })} />
              <span>Browser console capture</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.browserNetworkCapture} onChange={(event) => setDraft({ ...draft, browserNetworkCapture: event.target.checked })} />
              <span>Browser network capture</span>
            </label>
            <label className={styles.field}>
              <span>Workspace root path</span>
              <input value={draft.workspaceRootPath || ''} onChange={(event) => setDraft({ ...draft, workspaceRootPath: event.target.value || undefined })} />
            </label>
            <label className={styles.field}>
              <span>Session retention (days)</span>
              <input type="number" min={1} value={draft.sessionRetentionDays} onChange={(event) => setDraft({ ...draft, sessionRetentionDays: Number(event.target.value) || DEFAULT_SETTINGS.sessionRetentionDays })} />
            </label>
            <label className={styles.field}>
              <span>Memory summarization</span>
              <select value={draft.memorySummarizationPolicy} onChange={(event) => setDraft({ ...draft, memorySummarizationPolicy: event.target.value as AppSettings['memorySummarizationPolicy'] })}>
                <option value="light">Light</option>
                <option value="balanced">Balanced</option>
                <option value="aggressive">Aggressive</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>Terminal line limit</span>
              <input type="number" min={50} value={draft.terminalLineLimit} onChange={(event) => setDraft({ ...draft, terminalLineLimit: Number(event.target.value) || DEFAULT_SETTINGS.terminalLineLimit })} />
            </label>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.sectionTitle}>Main profiles</div>
          <div className={styles.settingsGrid}>
            {MAIN_PROFILE_DEFINITIONS.map((profile) => (
              <label key={profile.id} className={styles.field}>
                <span>{profile.defaultLabel} display name</span>
                <input
                  value={draft.profileDisplayNames[profile.id]}
                  onChange={(event) => setDraft({
                    ...draft,
                    profileDisplayNames: {
                      ...draft.profileDisplayNames,
                      [profile.id]: event.target.value
                    }
                  })}
                />
              </label>
            ))}
          </div>
        </div>

        <div className={styles.capabilityBox}>
          <div className={styles.capabilityStatus}>{capabilityLabel(selectedCapability)}</div>
          <div className={styles.capabilityMeta}>
            {selectedCapability
              ? `${selectedCapability.maxContextTokens} ctx · tools ${selectedCapability.supportsToolUse ? 'yes' : 'no'} · files ${selectedCapability.supportsNativeFileAttachments ? 'native' : 'preprocess'} · vision ${selectedCapability.supportsVision ? 'yes' : 'no'}`
              : 'No capability loaded.'}
          </div>
          {validation?.errors.map((error) => <div key={error} className={styles.validationLine}>{error}</div>)}
          {validation?.warnings.map((warning) => <div key={warning} className={styles.validationLine}>{warning}</div>)}
        </div>

        <div className={styles.modalFooter}>
          <button className={styles.secondaryButton} onClick={onClose} type="button">Close</button>
          <button className={styles.primaryButton} onClick={() => onSave(draft)} type="button" disabled={saveDisabled}>Save</button>
        </div>
      </div>
    </div>
  )
}

export function WorkspaceApp() {
  const {
    settings,
    sessions,
    activeSession,
    activeSessionId,
    currentCase,
    steps,
    browserTabs,
    activeBrowserTabId,
    panelMode,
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
    setPanelMode,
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
  const autopilotControlRef = useRef({ paused: false, stopped: false })

  const capabilityValidation = capability ? validateModelCapability(capability) : null

  const loadSessionState = async (sessionId: string | null, rootPath?: string, snapshotSettings: AppSettings = settings) => {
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
  }

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      await loadSessionState(activeSessionId, settings.workspaceRootPath, settings)
      setLoading(false)
    }
    void load()
  }, [])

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

  const attachFiles = async () => {
    if (!activeSession || !capability) return
    const files = await window.acnoryx.dialogs.selectFiles()
    if (files.length === 0) return
    const manifests = await window.acnoryx.imports.files(activeSession.summary.id, files, capability, settings.workspaceRootPath)
    const refreshed = await window.acnoryx.sessions.load(activeSession.summary.id, settings.workspaceRootPath) as SessionRecord
    setActiveSession(refreshed)
    const message = createMessage(
      'system',
      `${tLang(settings.language, 'Da import file', 'Imported files')}: ${(manifests as AttachmentManifest[]).map((item) => item.originalName).join(', ')}`,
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
      `${tLang(settings.language, 'Da import folder', 'Imported folder')}: ${manifest.originalPath}`,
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

  if (loading) {
    return (
      <div className={styles.loadingScreen}>
        <LoaderCircle className={styles.spin} size={18} />
        <span>Loading workspace…</span>
      </div>
    )
  }

  return (
    <div className={styles.shell}>
      <SessionSidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        language={settings.language}
        onCreate={() => void createSession()}
        onSelect={(sessionId) => void selectSession(sessionId)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <div className={styles.workspace}>
        <div className={styles.workspaceHeader}>
          <div className={styles.workspaceHeaderTitle}>
            <MonitorSmartphone size={14} />
            <span>{activeSession?.summary.title || 'Acnoryx'}</span>
          </div>
          <div className={styles.workspaceHeaderControls}>
            <button className={styles.iconButton} type="button" onClick={() => setPanelMode('chat_only')}>Chat</button>
            <button className={styles.iconButton} type="button" onClick={() => setPanelMode('chat_browser')}>Chat+Browser</button>
            <button className={styles.iconButton} type="button" onClick={() => setPanelMode('chat_terminal')}>Chat+Terminal</button>
            <button className={styles.iconButton} type="button" onClick={() => setPanelMode('chat_browser_terminal')}>All</button>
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

        <PanelGroup direction="horizontal" className={styles.mainPanels}>
          <Panel defaultSize={panelMode === 'chat_only' ? 100 : 58} minSize={34}>
            <div className={styles.chatColumn}>
              <OverviewPanel
                session={activeSession}
                caseState={currentCase}
                capability={capability}
                language={settings.language}
              />

              <PanelGroup direction="vertical">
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

              <div className={styles.composer}>
                <textarea
                  className={styles.composerInput}
                  placeholder={tLang(settings.language, 'Giao viec cho Human supervisor…', 'Give Human supervisor a task…')}
                  value={draftMessage}
                  onChange={(event) => setDraftMessage(event.target.value)}
                />
                <div className={styles.composerFooter}>
                  <div className={styles.composerActions}>
                    <button className={styles.iconButton} onClick={() => void attachFiles()} type="button"><ImageIcon size={14} /></button>
                    <button className={styles.iconButton} onClick={() => void attachFolder()} type="button"><FolderPlus size={14} /></button>
                    <button className={styles.iconButton} type="button"><Languages size={14} /></button>
                  </div>
                  <button
                    className={styles.primaryButton}
                    onClick={() => void submit()}
                    type="button"
                    disabled={!draftMessage.trim() || !capabilityValidation?.valid || isRunning}
                  >
                    {isRunning ? <LoaderCircle className={styles.spin} size={14} /> : <Send size={14} />}
                    <span>{tLang(settings.language, 'Chay autopilot', 'Run autopilot')}</span>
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
          </Panel>

          {panelMode !== 'chat_only' ? (
            <>
              <PanelResizeHandle className={styles.resizeHandle} />
              <Panel defaultSize={42} minSize={22}>
                {panelMode === 'chat_browser' ? (
                  <BrowserPanel
                    session={activeSession}
                    language={settings.language}
                    pickedElement={pickedElement}
                    onPickSaved={setPickedElement}
                    onAttachElement={attachPickedElement}
                    surfaceVisible={!settingsOpen}
                  />
                ) : panelMode === 'chat_terminal' ? (
                  <TerminalPanel language={settings.language} workspacePath={buildWorkspacePath(activeSession)} />
                ) : (
                  <PanelGroup direction="vertical">
                    <Panel defaultSize={66} minSize={34}>
                      <BrowserPanel
                        session={activeSession}
                        language={settings.language}
                        pickedElement={pickedElement}
                        onPickSaved={setPickedElement}
                        onAttachElement={attachPickedElement}
                        surfaceVisible={!settingsOpen}
                      />
                    </Panel>
                    <PanelResizeHandle className={styles.resizeHandle} />
                    <Panel defaultSize={34} minSize={18}>
                      <TerminalPanel language={settings.language} workspacePath={buildWorkspacePath(activeSession)} />
                    </Panel>
                  </PanelGroup>
                )}
              </Panel>
            </>
          ) : null}
        </PanelGroup>
      </div>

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
