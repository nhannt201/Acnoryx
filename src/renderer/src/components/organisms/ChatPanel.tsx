import { useRef, useEffect, useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import Lottie from 'lottie-react'
import {
  AlertCircle, RefreshCw,
  Minimize2, Image as ImageIcon, X, Pencil
} from 'lucide-react'
import { ChatBubble, ChatInput, ExecutionTraceBlock, ThinkingBlock, ToolApprovalModal } from '@/components/molecules'
import { Button, Text } from '@/components/atoms'
import { TodoPanel } from '@/components/organisms/TodoPanel'
import { useAppStore } from '@/stores/appStore'
import { sendChatMessage, fetchModelCapabilities } from '@/utils/api'
import { buildSystemPrompt } from '../../utils/systemPrompt'
import { parseToolCalls, executeTool, toolRequiresPermission, formatToolResults } from '@/utils/toolExecutor'
import {
  ANALYTIC_PLAN_NOTE_PATH,
  getOrchestratorToolDefinitions,
  getOrchestratorToolNames,
  runAnalyticPlanAgent,
  runAutoPilotVerifier,
  runCompactAgent,
  runConversationNameAgent,
  writeWorkspaceNote
} from '@/utils/sub-agent'
import type { ChatMessage, ChatError, FileAttachment, ToolCall, ToolResult, AgentExecutionTrace, AgentStep, QueuedMessage, Plan, PlanItem } from '@/types'
import styles from './ChatPanel.module.css'
import logoAnimation from '@/assets/lottie/logo-loading.json'

const MAX_AGENT_ITERATIONS = 25
const MAX_AUTO_NUDGES = 5

function buildConversationSummary(messages: ChatMessage[]): string {
  return messages
    .filter((message) => message.role !== 'system')
    .slice(-8)
    .map((message) => `${message.role}: ${message.content.slice(0, 240)}`)
    .join('\n')
}

function isDefaultConversationTitle(title: string, localizedNewChat: string): boolean {
  const normalized = title.trim().toLowerCase()
  if (!normalized) return true
  return [localizedNewChat.trim().toLowerCase(), 'new chat', 'cuộc trò chuyện mới']
    .filter(Boolean)
    .some((candidate) => normalized.startsWith(candidate))
}

function isRejectedGeneratedTitle(title: string, localizedNewChat: string): boolean {
  const normalized = title.trim().toLowerCase()
  if (!normalized) return true
  return [localizedNewChat.trim().toLowerCase(), 'new chat', 'cuộc trò chuyện mới']
    .filter(Boolean)
    .some((candidate) => normalized.startsWith(candidate))
}

function buildFallbackConversationTitle(message: string): string {
  const firstLine = message
    .replace(/\s+/g, ' ')
    .split(/\r?\n/)[0]
    .replace(/^[\s#>*\-\d.)]+/, '')
    .replace(/^['"“”‘’]+|['"“”‘’]+$/g, '')
    .trim()

  if (!firstLine) return ''

  const words = firstLine.split(/\s+/).slice(0, 6)
  const title = words.join(' ').slice(0, 60).trim()
  if (!title) return ''
  return title.charAt(0).toUpperCase() + title.slice(1)
}

function sanitizeGeneratedConversationTitle(title: string): string {
  return title
    .replace(/<think[\s\S]*?<\/think>/gi, ' ')
    .replace(/^```[\w-]*\s*|```$/g, ' ')
    .split(/\r?\n/)
    .map((line) => line.replace(/^title\s*:\s*/i, '').replace(/^#+\s*/, '').trim())
    .find(Boolean)?.replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || ''
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((entry) => stableStringify(entry)).join(',')}]`
  return `{${Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`)
    .join(',')}}`
}

function dedupeToolCalls(calls: ToolCall[]): ToolCall[] {
  const seen = new Set<string>()
  return calls.filter((call) => {
    const key = `${call.name}:${stableStringify(call.arguments)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function collectPlanLeaves(items: PlanItem[]): PlanItem[] {
  return items.flatMap((item) => item.children.length > 0 ? collectPlanLeaves(item.children) : [item])
}

function buildPlanStatusSnapshot(plan: Plan | null | undefined): string {
  if (!plan) return 'No active plan.'
  const leaves = collectPlanLeaves(plan.items)
  const done = leaves.filter((item) => item.status === 'done').length
  const inProgress = leaves.filter((item) => item.status === 'in-progress').length
  const blocked = leaves.filter((item) => item.status === 'error').length
  const remaining = leaves.filter((item) => !['done', 'skipped'].includes(item.status))
  const pendingTitles = remaining.slice(0, 6).map((item) => item.title).join(' | ')
  return [
    `Plan: ${plan.title}`,
    `Revision: ${plan.revision || 0}`,
    `Completed: ${done}/${leaves.length}`,
    `Active: ${inProgress}`,
    `Blocked: ${blocked}`,
    remaining.length > 0 ? `Remaining: ${pendingTitles}` : 'Remaining: none',
    plan.revisionReason ? `Revision reason: ${plan.revisionReason}` : null
  ].filter(Boolean).join('\n')
}

function looksLikeDeferredOrProposalResponse(content: string): boolean {
  const lower = content.toLowerCase().trim()
  return [
    /would you like me|do you want me|i can help|i can:|let me know/i,
    /bạn có muốn|tôi có thể|hãy cho tôi biết|nếu bạn muốn/i
  ].some((pattern) => pattern.test(lower))
}

function buildAutoContinueMessage(userRequest: string, reason: string, planStatus: string, analyticNote?: string): string {
  return [
    '[AUTO_VERIFY]: The user target is not satisfied yet.',
    `Original target: ${userRequest}`,
    `Why you must continue: ${reason}`,
    analyticNote ? `Analytic note:\n${analyticNote}` : null,
    `Current plan status:\n${planStatus}`,
    'Continue autonomously now. Use tools, create or revise the plan if needed, and do not stop with a proposal or a question unless truly missing required information.'
  ].filter(Boolean).join('\n\n')
}

function cloneAgentStep(step: AgentStep): AgentStep {
  return {
    ...step,
    subAgentTask: step.subAgentTask
      ? {
          ...step.subAgentTask,
          toolSteps: step.subAgentTask.toolSteps.map((toolStep) => ({ ...toolStep }))
        }
      : undefined
  }
}

function filterVisibleAgentSteps(steps: AgentStep[]): AgentStep[] {
  return steps.filter((step) => step.surface !== 'hidden')
}

function buildExecutionTrace(
  steps: AgentStep[],
  executionMode: 'auto' | 'ask',
  contextUsage: AgentExecutionTrace['contextUsage'],
  label: string,
  summary?: string
): AgentExecutionTrace | null {
  const visibleSteps = filterVisibleAgentSteps(steps)
  if (visibleSteps.length === 0) return null

  const hasError = visibleSteps.some((step) => step.status === 'error')
  const isRunning = visibleSteps.some((step) => step.status === 'running')
  const doneCount = visibleSteps.filter((step) => step.status === 'done').length

  return {
    id: crypto.randomUUID(),
    label,
    status: hasError ? 'error' : isRunning ? 'running' : 'done',
    startedAt: visibleSteps[0].timestamp,
    completedAt: isRunning ? undefined : Date.now(),
    autoMode: executionMode === 'auto',
    summary: summary || `${doneCount}/${visibleSteps.length} steps complete`,
    contextUsage,
    steps: visibleSteps.map((step) => cloneAgentStep(step))
  }
}

function ChatTitleHeader({
  title,
  onRename,
  canCompact,
  onCompact,
  compactHighlighted
}: {
  title: string
  onRename: (t: string) => void
  canCompact?: boolean
  onCompact?: () => void | Promise<void>
  compactHighlighted?: boolean
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)
  const inputRef = useRef<HTMLInputElement>(null)

  const startEdit = () => {
    setDraft(title)
    setEditing(true)
    setTimeout(() => { inputRef.current?.select() }, 30)
  }

  const commit = () => {
    const trimmed = draft.trim()
    if (trimmed && trimmed !== title) onRename(trimmed)
    setEditing(false)
  }

  return (
    <div className={styles.chatHeader}>
      <div className={styles.chatHeaderMain}>
        {editing ? (
          <input
            ref={inputRef}
            className={styles.chatTitleInput}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit()
              if (e.key === 'Escape') setEditing(false)
            }}
            autoFocus
          />
        ) : (
          <div className={styles.chatTitleDisplay} onDoubleClick={startEdit} title={t('chat.doubleClickRename')}>
            <span className={styles.chatTitleText}>{title}</span>
            <Pencil size={10} className={styles.chatTitleHint} />
          </div>
        )}
      </div>
      {canCompact && onCompact && (
        <div className={styles.chatHeaderActions}>
          <button
            className={`${styles.compactHeaderBtn} ${compactHighlighted ? styles.compactHeaderBtnWarn : ''}`}
            onClick={() => { void onCompact() }}
            title={t('chat.compact')}
            type="button"
          >
            <Minimize2 size={12} />
            <span>{t('chat.compact')}</span>
          </button>
        </div>
      )}
    </div>
  )
}

export function ChatPanel() {
  const { t, i18n } = useTranslation()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const compactingRef = useRef(false)

  const providerConfig = useAppStore((s) => s.providerConfig)
  const activeConversationId = useAppStore((s) => s.activeConversationId)
  const conversations = useAppStore((s) => s.conversations)
  const updateConversation = useAppStore((s) => s.updateConversation)
  const addConversation = useAppStore((s) => s.addConversation)
  const isStreaming = useAppStore((s) => s.isStreaming)
  const setIsStreaming = useAppStore((s) => s.setIsStreaming)
  const todoPlans = useAppStore((s) => s.todoPlans)
  const workspacePermissions = useAppStore((s) => s.workspacePermissions)
  const executionMode = useAppStore((s) => s.executionMode)
  const toolConfigs = useAppStore((s) => s.toolConfigs)

  // Agent steps
  const agentSteps = useAppStore((s) => s.agentSteps)
  const addAgentStep = useAppStore((s) => s.addAgentStep)
  const updateAgentStep = useAppStore((s) => s.updateAgentStep)
  const clearAgentSteps = useAppStore((s) => s.clearAgentSteps)
  const clearSubAgentTasks = useAppStore((s) => s.clearSubAgentTasks)

  // Message queue
  const queuedMessages = useAppStore((s) => s.queuedMessages)
  const addQueuedMessage = useAppStore((s) => s.addQueuedMessage)
  const popQueuedMessage = useAppStore((s) => s.popQueuedMessage)

  // Global memory
  const addGlobalMemory = useAppStore((s) => s.addGlobalMemory)

  // Right sidebar
  const setRightSidebarVisible = useAppStore((s) => s.setRightSidebarVisible)
  const addTerminalEntry = useAppStore((s) => s.addTerminalEntry)
  const customRootDir = useAppStore((s) => s.customRootDir)

  const [thinkingContent, setThinkingContent] = useState('')
  const [thinkingDuration, setThinkingDuration] = useState(0)
  const [isThinking, setIsThinking] = useState(false)
  const [pendingApproval, setPendingApproval] = useState<{
    toolCalls: ToolCall[]
    resolve: (approved: ToolCall[]) => void
  } | null>(null)
  const [screenshotModal, setScreenshotModal] = useState<string | null>(null)
  const [liveExecutionTrace, setLiveExecutionTrace] = useState<AgentExecutionTrace | null>(null)

  const addTodoPlan = useAppStore((s) => s.addTodoPlan)
  const updateTodoPlan = useAppStore((s) => s.updateTodoPlan)
  const removeTodoPlan = useAppStore((s) => s.removeTodoPlan)

  const activeConversation = conversations.find((c) => c.id === activeConversationId)
  const messages = activeConversation?.messages || []
  // Per-conversation workspace: derived from conversation record
  const workspacePath = activeConversation?.workspacePath ?? null
  const activePlan = todoPlans.find((p) => p.conversationId === activeConversationId)

  // Always ensure the conversation workspace exists and migrate any legacy metadata layout.
  useEffect(() => {
    if (!activeConversationId) return
    ;(window as any).api?.ensureConversationWorkspace?.(activeConversationId, customRootDir).then((path: string) => {
      if (path && path !== activeConversation?.workspacePath) {
        updateConversation(activeConversationId, { workspacePath: path })
      }
    })
  }, [activeConversation?.workspacePath, activeConversationId, customRootDir]) // eslint-disable-line react-hooks/exhaustive-deps

  // Handle plan creation/update events from tool executor
  useEffect(() => {
    const buildPlanItems = (tasks: Array<{ title: string; children?: unknown[]; parallel?: boolean }>): import('@/types').PlanItem[] => {
      return (tasks || []).map((t) => ({
        id: crypto.randomUUID(),
        title: t.title,
        status: 'pending' as const,
        children: t.children ? buildPlanItems(t.children as Array<{ title: string; children?: unknown[]; parallel?: boolean }>) : [],
        parallel: t.parallel || false,
        failedAttempts: [],
        createdAt: Date.now()
      }))
    }

    const collectLeafItems = (items: import('@/types').PlanItem[]): import('@/types').PlanItem[] =>
      items.flatMap((item) => item.children.length > 0 ? collectLeafItems(item.children) : [item])

    const isPlanComplete = (items: import('@/types').PlanItem[]): boolean => {
      const leaves = collectLeafItems(items)
      return leaves.length > 0 && leaves.every((item) => item.status === 'done')
    }

    const handleCreatePlan = (e: Event) => {
      const { title, tasks } = (e as CustomEvent).detail
      if (!activeConversationId) return
      if (activePlan) {
        removeTodoPlan(activePlan.id)
      }
      const plan = {
        id: crypto.randomUUID(),
        title,
        items: buildPlanItems(tasks),
        completed: false,
        createdAt: Date.now(),
        conversationId: activeConversationId
      }
      addTodoPlan(plan)
    }

    const handleUpdatePlan = (e: Event) => {
      const { title, reason, tasks, completed } = (e as CustomEvent).detail
      if (!activePlan) return
      const updates: Record<string, unknown> = { revision: (activePlan.revision || 0) + 1, revisionReason: reason }
      if (title) updates.title = title
      if (tasks) updates.items = buildPlanItems(tasks)
      if (typeof completed === 'boolean') updates.completed = completed
      else if (tasks) updates.completed = isPlanComplete(buildPlanItems(tasks))
      updateTodoPlan(activePlan.id, updates)
    }

    const handleAddPlanItem = (e: Event) => {
      const { title, parentId, position } = (e as CustomEvent).detail
      if (!activePlan) return
      const newItem: import('@/types').PlanItem = {
        id: crypto.randomUUID(), title, status: 'pending', children: [], failedAttempts: [], createdAt: Date.now()
      }
      if (parentId) {
        // Add as child of parent item (recursive find)
        const addToParent = (items: import('@/types').PlanItem[]): import('@/types').PlanItem[] =>
          items.map(item => item.id === parentId
            ? { ...item, children: position != null ? [...item.children.slice(0, position), newItem, ...item.children.slice(position)] : [...item.children, newItem] }
            : { ...item, children: addToParent(item.children) })
        const updatedItems = addToParent(activePlan.items)
        updateTodoPlan(activePlan.id, { items: updatedItems, completed: isPlanComplete(updatedItems) })
      } else {
        const items = position != null
          ? [...activePlan.items.slice(0, position), newItem, ...activePlan.items.slice(position)]
          : [...activePlan.items, newItem]
        updateTodoPlan(activePlan.id, { items, completed: isPlanComplete(items) })
      }
    }

    const handleUpdatePlanItem = (e: Event) => {
      const { itemId, status, title, message } = (e as CustomEvent).detail
      if (!activePlan) return
      const updateItem = (items: import('@/types').PlanItem[]): import('@/types').PlanItem[] =>
        items.map(item => item.id === itemId
          ? { ...item, status, ...(title ? { title } : {}), ...(message ? { statusMessage: message } : {}) }
          : { ...item, children: updateItem(item.children) })
      const updatedItems = updateItem(activePlan.items)
      updateTodoPlan(activePlan.id, { items: updatedItems, completed: isPlanComplete(updatedItems) })
    }

    const handleRemovePlanItem = (e: Event) => {
      const { itemId } = (e as CustomEvent).detail
      if (!activePlan) return
      const removeItem = (items: import('@/types').PlanItem[]): import('@/types').PlanItem[] =>
        items.filter(item => item.id !== itemId).map(item => ({ ...item, children: removeItem(item.children) }))
      const updatedItems = removeItem(activePlan.items)
      updateTodoPlan(activePlan.id, { items: updatedItems, completed: isPlanComplete(updatedItems) })
    }

    // Legacy handlers
    const handleUpdateTask = (e: Event) => {
      const { taskIndex, status } = (e as CustomEvent).detail
      if (!activePlan) return
      const items = [...activePlan.items]
      if (items[taskIndex]) {
        items[taskIndex] = { ...items[taskIndex], status }
      }
      updateTodoPlan(activePlan.id, { items, completed: isPlanComplete(items) })
    }

    const handleRevisePlan = (e: Event) => {
      const { reason, newTasks } = (e as CustomEvent).detail
      if (!activePlan) return
      updateTodoPlan(activePlan.id, {
        items: buildPlanItems(newTasks || []),
        revision: (activePlan.revision || 0) + 1,
        revisionReason: reason,
        completed: false
      })
    }

    const handleSaveGlobalMemory = (e: Event) => {
      const { key, content } = (e as CustomEvent).detail
      addGlobalMemory({ id: crypto.randomUUID(), key, value: content, conversationId: '', createdAt: Date.now(), scope: 'global' })
    }

    window.addEventListener('acnoryx:create-plan', handleCreatePlan)
    window.addEventListener('acnoryx:update-plan', handleUpdatePlan)
    window.addEventListener('acnoryx:add-plan-item', handleAddPlanItem)
    window.addEventListener('acnoryx:update-plan-item', handleUpdatePlanItem)
    window.addEventListener('acnoryx:remove-plan-item', handleRemovePlanItem)
    window.addEventListener('acnoryx:update-task', handleUpdateTask)
    window.addEventListener('acnoryx:revise-plan', handleRevisePlan)
    window.addEventListener('acnoryx:save-global-memory', handleSaveGlobalMemory)

    return () => {
      window.removeEventListener('acnoryx:create-plan', handleCreatePlan)
      window.removeEventListener('acnoryx:update-plan', handleUpdatePlan)
      window.removeEventListener('acnoryx:add-plan-item', handleAddPlanItem)
      window.removeEventListener('acnoryx:update-plan-item', handleUpdatePlanItem)
      window.removeEventListener('acnoryx:remove-plan-item', handleRemovePlanItem)
      window.removeEventListener('acnoryx:update-task', handleUpdateTask)
      window.removeEventListener('acnoryx:revise-plan', handleRevisePlan)
      window.removeEventListener('acnoryx:save-global-memory', handleSaveGlobalMemory)
    }
  }, [activeConversationId, activePlan, addTodoPlan, updateTodoPlan, addGlobalMemory, removeTodoPlan])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const classifyError = (err: Error): ChatError => {
    const msg = err.message.toLowerCase()
    if (err.name === 'AbortError') return { type: 'aborted', message: t('chat.stopped'), retryable: false }
    if (msg.includes('timeout') || msg.includes('timed out')) return { type: 'timeout', message: t('chat.errorTimeout'), retryable: true }
    if (msg.includes('fetch') || msg.includes('network') || msg.includes('failed')) return { type: 'network', message: t('chat.errorNetwork'), retryable: true }
    if (msg.includes('413') || msg.includes('token') || msg.includes('too long') || msg.includes('context length'))
      return { type: 'token_limit', message: t('chat.errorTokenLimit'), retryable: false }
    if (msg.includes('500') || msg.includes('502') || msg.includes('503'))
      return { type: 'api_error', message: `${t('chat.errorApi')}: ${err.message}`, retryable: true }
    return { type: 'unknown', message: err.message, retryable: true }
  }

  /**
   * Request user approval for tool calls (in 'ask' mode).
   * Returns only the approved tool calls.
   */
  const requestApproval = useCallback((toolCalls: ToolCall[]): Promise<ToolCall[]> => {
    return new Promise((resolve) => {
      setPendingApproval({ toolCalls, resolve })
    })
  }, [])

  const handleApprove = useCallback((approvedIds: string[]) => {
    if (!pendingApproval) return
    const approved = pendingApproval.toolCalls.filter((tc) => approvedIds.includes(tc.id))
    pendingApproval.resolve(approved)
    setPendingApproval(null)
  }, [pendingApproval])

  const handleDeny = useCallback(() => {
    if (!pendingApproval) return
    pendingApproval.resolve([])
    setPendingApproval(null)
  }, [pendingApproval])

  const handleSend = useCallback(async (content: string, attachments?: FileAttachment[]) => {
    if (!activeConversationId || !providerConfig.model) return

    const getLiveConversation = () => useAppStore.getState().conversations.find((conversation) => conversation.id === activeConversationId)
    const getLivePlan = () => useAppStore.getState().todoPlans.find((plan) => plan.conversationId === activeConversationId)

    // If agent is already running, queue the message
    if (isStreaming) {
      addQueuedMessage({
        id: crypto.randomUUID(),
        content,
        attachments,
        timestamp: Date.now()
      })
      return
    }

    setIsStreaming(true)
    setIsThinking(true)
    setThinkingContent('')
    clearAgentSteps()
    clearSubAgentTasks()
    setLiveExecutionTrace(null)

    const thinkingStart = Date.now()
    const abortController = new AbortController()
    abortRef.current = abortController

    // Guarantee workspace is initialised before the agent starts any file ops
    let effectiveWorkspace = workspacePath
    try {
      const ensuredWorkspace = await (window as any).api?.ensureConversationWorkspace?.(activeConversationId, customRootDir) ?? effectiveWorkspace ?? null
      effectiveWorkspace = ensuredWorkspace
      if (effectiveWorkspace && effectiveWorkspace !== workspacePath) {
        updateConversation(activeConversationId, { workspacePath: effectiveWorkspace })
      }
    } catch { /* proceed without workspace — safePath will surface the error per-tool */ }

    let persistedAttachments = attachments && attachments.length > 0 ? [...attachments] : undefined
    const userMsgCount = messages.filter((message) => message.role === 'user').length + 1
    const userMsgId = crypto.randomUUID()

    if (effectiveWorkspace && persistedAttachments && persistedAttachments.length > 0) {
      try {
        const saved = await (window as any).api?.saveMessageAttachments?.(
          effectiveWorkspace,
          userMsgId,
          persistedAttachments.map((attachment: FileAttachment) => ({
            name: attachment.name,
            content: attachment.content,
            dataUrl: attachment.dataUrl
          }))
        )

        if (Array.isArray(saved)) {
          const savedMap = new Map(saved.map((entry: { name: string; savedPath: string }) => [entry.name, entry.savedPath]))
          persistedAttachments = persistedAttachments.map((attachment) => ({
            ...attachment,
            savedPath: savedMap.get(attachment.name)
          }))
        }
      } catch {
        // ignore attachment persistence failures and continue with in-memory attachments
      }
    }

    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content,
      timestamp: Date.now(),
      attachments: persistedAttachments && persistedAttachments.length > 0 ? persistedAttachments : undefined
    }

    let currentMessages = [...messages, userMsg]
    updateConversation(activeConversationId, {
      messages: currentMessages,
      updatedAt: Date.now()
    })

    let pendingConversationTitle: { stepId: string; fallbackTitle: string; userMessage: string } | null = null
    let analyticPlanNote = ''
    let analyticAutoModeNote = ''

    if (userMsgCount === 1 && providerConfig.model) {
      const titleBeforeRename = getLiveConversation()?.title || ''
      const isDefaultTitle = isDefaultConversationTitle(titleBeforeRename, t('chat.newChat'))
      if (isDefaultTitle) {
        const namingStepId = crypto.randomUUID()
        addAgentStep({
          id: namingStepId,
          type: 'subagent',
          label: 'System: Conversation Name',
          status: 'running',
          timestamp: Date.now(),
          surface: 'hidden'
        })

        const fallbackTitle = sanitizeGeneratedConversationTitle(buildFallbackConversationTitle(content))
        if (fallbackTitle && fallbackTitle !== titleBeforeRename) {
          useAppStore.getState().updateConversation(activeConversationId, { title: fallbackTitle, updatedAt: Date.now() })
        }
        pendingConversationTitle = { stepId: namingStepId, fallbackTitle, userMessage: content }
      }
    }

    // Always fetch the latest context length from the API (use detected max)
    let effectiveDetectedCtx = providerConfig.detectedContextWindow
    let effectiveSupportsTools = providerConfig.supportsTools ?? false
    if (providerConfig.model) {
      try {
        const caps = await fetchModelCapabilities(providerConfig.baseUrl, providerConfig.provider, providerConfig.model)
        effectiveDetectedCtx = caps.contextLength ?? effectiveDetectedCtx
        effectiveSupportsTools = caps.supportsTools
        useAppStore.getState().setProviderConfig({
          detectedContextWindow: caps.contextLength ?? undefined,
          supportsTools: caps.supportsTools,
          supportsImages: caps.supportsImages
        })
      } catch { /* ignore — will fall back to previous or 32768 */ }
    }

    const enabledTools = toolConfigs.filter((tc) => tc.enabled).map((tc) => tc.name)
    const orchestratorToolNames = getOrchestratorToolNames(enabledTools)
    const ctxLimit = providerConfig.contextWindow ?? effectiveDetectedCtx ?? 32768
    const estTokens = Math.ceil(currentMessages.reduce((a, m) => a + m.content.length + (m.thinking?.length || 0), 0) / 3)

    if (providerConfig.model) {
      const analyticStepId = crypto.randomUUID()
      addAgentStep({
        id: analyticStepId,
        type: 'subagent',
        label: 'System: Analytic Plan',
        status: 'running',
        timestamp: Date.now(),
        surface: 'chat'
      })

      try {
        const analytic = await runAnalyticPlanAgent(
          providerConfig.baseUrl,
          providerConfig.provider,
          providerConfig.model,
          effectiveWorkspace,
          content,
          buildConversationSummary(currentMessages),
          getLivePlan()?.title ?? null,
          i18n.language
        )

        analyticPlanNote = analytic.noteMarkdown.trim()
        analyticAutoModeNote = analytic.autoModeNote.trim()

        if (!analytic.skipUpdate && effectiveWorkspace && analyticPlanNote) {
          await writeWorkspaceNote(effectiveWorkspace, ANALYTIC_PLAN_NOTE_PATH, analyticPlanNote)
        }

        updateAgentStep(analyticStepId, { status: 'done', detail: analytic.summary.slice(0, 120) || undefined })

        const livePlan = getLivePlan()
        if ((analytic.shouldDropPlan || analytic.topicChanged) && livePlan) {
          removeTodoPlan(livePlan.id)
        }

        if (analytic.needsPlan || analytic.shouldUpdatePlan) {
          await executeTool({
            id: crypto.randomUUID(),
            name: 'agent_plan',
            arguments: {
              request: analytic.shouldUpdatePlan
                ? 'Update the current plan to match the latest user request and analytic summary.'
                : 'Create a structured plan for the latest user request using the analytic summary.',
              context: [
                `Analytic summary: ${analytic.summary}`,
                analytic.suggestedPlanTitle ? `Suggested plan title: ${analytic.suggestedPlanTitle}` : null,
                getLivePlan()?.title ? `Current plan title: ${getLivePlan()?.title}` : 'Current plan title: (none)',
                `Latest user request: ${content}`
              ].filter(Boolean).join('\n')
            }
          }, effectiveWorkspace)
        }
      } catch {
        updateAgentStep(analyticStepId, { status: 'error' })
      }
    }

    const systemPrompt = buildSystemPrompt({
      workspacePath: effectiveWorkspace,
      permissions: workspacePermissions,
      executionMode,
      enabledTools: orchestratorToolNames,
      supportsTools: effectiveSupportsTools,
      language: i18n.language,
      osPlatform: navigator.platform,
      contextUsed: estTokens,
      contextTotal: ctxLimit
    })

    // Agent loop
    let iteration = 0
    let shouldContinue = true
    let noToolNudgeCount = 0
    const collectedSources: { url: string; title: string }[] = []

    const looksLikeIncompleteTask = (content: string): boolean => {
      const lower = content.toLowerCase().trim()
      // Explicit completion signals → treat as done
      const donePatterns = [
        /\b(done|complete[d]?|finish[ed]?|all set|that's it|that is all)\b/,
        /\b(hoàn thành|xong|xong rồi|vậy là xong|tóm lại)\b/,
        /\b(let me know|feel free|hope this helps|anything else|is there anything)\b/,
        /\b(nếu bạn cần|có gì cần|hy vọng|cảm ơn)\b/
      ]
      if (donePatterns.some((p) => p.test(lower))) return false
      // Signals of ongoing/planned work → keep going
      const inProgressPatterns = [
        /^(ok|okay|sure|alright|understood|got it)[,.!]?\s*(i('ll| will| am| need)| let me| now i| next)/i,
        /\b(i('ll| will) (now|next|also|then|proceed|continue|start|begin|try))/,
        /\b(let me |now i('ll| will)|next (i('ll| will)|step|up)|first (i('ll| will)|let))/,
        /\b(sau đó|tiếp theo|bây giờ tôi|tôi sẽ|tiến hành|thực hiện tiếp)/
      ]
      if (inProgressPatterns.some((p) => p.test(lower))) return true
      // Default: treat as complete to avoid runaway loops
      return false
    }

    while (shouldContinue && iteration < MAX_AGENT_ITERATIONS) {
      iteration++
      shouldContinue = false

      const stepId = crypto.randomUUID()
      addAgentStep({
        id: stepId,
        type: 'thinking',
        label: iteration === 1 ? t('chat.thinking') : t('chat.iteration', { n: iteration }),
        status: 'running',
        timestamp: Date.now(),
        surface: 'chat'
      })

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        isStreaming: true
      }

      let fullContent = ''
      let fullThinking = ''
      let thinkingDone = false
      const nativeToolCalls: ToolCall[] = []

      try {
        // Build messages for API
        const apiMessages = currentMessages.map((m) => {
          let msgContent = m.content
          if (m.attachments && m.attachments.length > 0) {
            const fileDescriptions = m.attachments
              .map((a) => {
                if (a.content) {
                  const fileHeader = a.savedPath ? `[Workspace file: ${a.savedPath}]` : `[File: ${a.name}]`
                  return `${fileHeader}\n${a.content}`
                }
                if (a.savedPath) return `[Workspace attachment: ${a.savedPath} (${a.type}, ${(a.size / 1024).toFixed(1)}KB)]`
                return `[Attached file: ${a.name} (${a.type}, ${(a.size / 1024).toFixed(1)}KB)]`
              })
              .join('\n\n')
            msgContent = `${msgContent}\n\n${fileDescriptions}`
          }
          return { role: m.role, content: msgContent }
        })

        const messagesWithSystem = [
          { role: 'system', content: systemPrompt },
          ...(analyticPlanNote ? [{ role: 'system', content: `Analytic note:\n${analyticPlanNote}` }] : []),
          ...apiMessages
        ]

        // Prepare native tools if model supports them
        const apiOptions: { tools?: any[]; onToolCalls?: (calls: { name: string; arguments: Record<string, unknown> }[]) => void } = {}

        if (effectiveSupportsTools) {
          apiOptions.tools = getOrchestratorToolDefinitions(orchestratorToolNames)
          apiOptions.onToolCalls = (calls) => {
            for (const c of calls) {
              if (c.name) {
                nativeToolCalls.push({
                  id: crypto.randomUUID(),
                  name: c.name,
                  arguments: c.arguments
                })
              }
            }
          }
        }

        await sendChatMessage(
          providerConfig.baseUrl,
          providerConfig.provider,
          providerConfig.model,
          messagesWithSystem,
          (text, thinking) => {
            if (thinking) {
              fullThinking += thinking
              setThinkingContent(fullThinking)
              return
            }
            if (!thinkingDone) {
              thinkingDone = true
              setIsThinking(false)
              setThinkingDuration((Date.now() - thinkingStart) / 1000)
            }
            fullContent += text
            updateConversation(activeConversationId, {
              messages: [...currentMessages, { ...assistantMsg, content: fullContent }],
              updatedAt: Date.now()
            })
          },
          abortController.signal,
          { ...apiOptions, contextWindow: ctxLimit }
        )
      } catch (err) {
        const chatError = classifyError(err as Error)
        updateAgentStep(stepId, { status: 'error' })
        if (chatError.type !== 'aborted') {
          currentMessages = [
            ...currentMessages,
            { ...assistantMsg, content: fullContent, error: chatError, isStreaming: false }
          ]
          updateConversation(activeConversationId, {
            messages: currentMessages,
            updatedAt: Date.now()
          })
        }
        break
      }

      // Save the assistant message
      const finalAssistantMsg: ChatMessage = {
        ...assistantMsg,
        content: fullContent,
        thinking: fullThinking || undefined,
        thinkingDuration: (Date.now() - thinkingStart) / 1000,
        isStreaming: false
      }
      currentMessages = [...currentMessages, finalAssistantMsg]
      updateConversation(activeConversationId, {
        messages: currentMessages,
        updatedAt: Date.now()
      })
      updateAgentStep(stepId, { status: 'done' })

      // Check for tool calls: native (from API) + text-parsed (from response text)
      const textToolCalls = parseToolCalls(fullContent)
      const allToolCalls = dedupeToolCalls([...nativeToolCalls, ...textToolCalls])
      if (allToolCalls.length === 0) {
        let shouldAutoContinue = false
        let autoContinueReason = ''

        if (executionMode === 'auto' && noToolNudgeCount < MAX_AUTO_NUDGES) {
          const verifyStepId = crypto.randomUUID()
          addAgentStep({
            id: verifyStepId,
            type: 'subagent',
            label: t('chat.verifyingTarget', { defaultValue: 'System: Verify' }),
            status: 'running',
            timestamp: Date.now(),
            surface: 'chat'
          })

          try {
            const livePlan = getLivePlan()
            const verification = await runAutoPilotVerifier(
              providerConfig.baseUrl,
              providerConfig.provider,
              providerConfig.model,
              content,
              fullContent,
              buildConversationSummary(currentMessages),
              buildPlanStatusSnapshot(livePlan),
              analyticPlanNote,
              i18n.language
            )
            shouldAutoContinue = verification.shouldContinue
            autoContinueReason = verification.remainingWork || verification.reason
            updateAgentStep(verifyStepId, {
              status: 'done',
              detail: (verification.complete
                ? verification.reason
                : autoContinueReason || verification.reason).slice(0, 140) || undefined
            })
          } catch {
            const livePlan = getLivePlan()
            shouldAutoContinue = (
              !fullContent.trim() ||
              looksLikeIncompleteTask(fullContent) ||
              looksLikeDeferredOrProposalResponse(fullContent) ||
              !!(livePlan && !livePlan.completed)
            )
            autoContinueReason = looksLikeDeferredOrProposalResponse(fullContent)
              ? 'The last reply only proposed next steps instead of finishing the requested work.'
              : 'The last reply does not clearly satisfy the user target yet.'
            updateAgentStep(verifyStepId, { status: 'error' })
          }
        }

        if (executionMode === 'auto' && noToolNudgeCount < MAX_AUTO_NUDGES && shouldAutoContinue) {
          noToolNudgeCount++
          const livePlan = getLivePlan()
          const nudgeMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'system',
            content: buildAutoContinueMessage(content, autoContinueReason || t('chat.autoContinue'), buildPlanStatusSnapshot(livePlan), analyticAutoModeNote),
            timestamp: Date.now()
          }
          currentMessages = [...currentMessages, nudgeMsg]
          updateConversation(activeConversationId, { messages: currentMessages, updatedAt: Date.now() })
          shouldContinue = true
          setIsThinking(true)
          setThinkingContent('')
          continue
        }
        break
      }

      // Filter out disabled tools
      const allowedToolCalls = allToolCalls.filter((tc) => orchestratorToolNames.includes(tc.name))
      if (allowedToolCalls.length === 0) break

      // Model is actively using tools — reset nudge counter
      noToolNudgeCount = 0

      // Determine which tools to execute
      let toolsToExecute: ToolCall[] = allowedToolCalls

      if (executionMode === 'ask') {
        const needsApproval = allowedToolCalls.filter(
          (tc) => toolRequiresPermission(tc.name, workspacePermissions)
        )
        const autoApproved = allowedToolCalls.filter(
          (tc) => !toolRequiresPermission(tc.name, workspacePermissions)
        )

        if (needsApproval.length > 0) {
          const approved = await requestApproval(needsApproval)
          toolsToExecute = [...autoApproved, ...approved]
        } else {
          toolsToExecute = autoApproved
        }
      }

      if (toolsToExecute.length === 0) break

      // Execute tools with step tracking
      const results: ToolResult[] = []
      for (const tc of toolsToExecute) {
        const toolStepId = crypto.randomUUID()
        const toolType = tc.name.startsWith('browser_')
          ? 'browser' as const
          : tc.name === 'run_command'
            ? 'terminal' as const
            : tc.name.startsWith('web_')
              ? 'search' as const
              : 'tool' as const
        addAgentStep({
          id: toolStepId,
          type: toolType,
          label: t(`chat.toolLabels.${tc.name}`, { defaultValue: tc.name.replace(/_/g, ' ') }),
          status: 'running',
          timestamp: Date.now(),
          surface: 'chat',
          detail: JSON.stringify(tc.arguments).slice(0, 100)
        })

        if (tc.name === 'run_command') {
          setRightSidebarVisible(true)
        }

        const result = await executeTool(tc, effectiveWorkspace)
        results.push(result)
        updateAgentStep(toolStepId, { status: result.success ? 'done' : 'error' })

        if (result.success && (tc.name === 'web_search' || tc.name === 'web_scrape')) {
          // Collect source URLs for citations
          if (tc.name === 'web_search' && result.result) {
            const urlMatches = result.result.matchAll(/URL:\s*(.+)/gi)
            for (const m of urlMatches) {
              const srcUrl = m[1].trim()
              if (srcUrl && !collectedSources.some((s) => s.url === srcUrl)) {
                // Extract title from result line above URL
                const lines = result.result.split('\n')
                const urlLineIdx = lines.findIndex((l) => l.includes(srcUrl))
                const titleLine = urlLineIdx > 0 ? lines[urlLineIdx - 1].replace(/^\d+\.\s*/, '').trim() : srcUrl
                collectedSources.push({ url: srcUrl, title: titleLine })
              }
            }
          } else if (tc.name === 'web_scrape' && result.result) {
            const scrapeUrl = tc.arguments.url as string
            const titleMatch = result.result.match(/^Title:\s*(.+)/i)
            if (scrapeUrl && !collectedSources.some((s) => s.url === scrapeUrl)) {
              collectedSources.push({ url: scrapeUrl, title: titleMatch ? titleMatch[1].trim() : scrapeUrl })
            }
          }
        }

        // Track terminal output
        if (tc.name === 'run_command') {
          addTerminalEntry({
            id: crypto.randomUUID(),
            command: tc.arguments.command as string,
            output: result.result,
            timestamp: Date.now()
          })
        }
      }

      // Add tool results as a system message and loop
      const toolResultContent = formatToolResults(results)
      const hasToolErrors = results.some((r) => !r.success)
      let systemContent = toolResultContent

      // Build smart fix hints for known failure patterns
      if (hasToolErrors) {
        const hints: string[] = []
        for (let ri = 0; ri < toolsToExecute.length; ri++) {
          const tc = toolsToExecute[ri]
          const res = results[ri]
          if (!res.success) {
            if (tc.name === 'run_command') {
              const cmd = (tc.arguments.command as string) || ''
              // Detect shell file-creation patterns (bash-style redirection / heredoc)
              if (/>>?\s*\w|cat\s.*<<|printf\s.*>>?|tee\s|type\s.*>/i.test(cmd)) {
                hints.push(
                  'CRITICAL: You used shell redirection to write a file — this does NOT work on Windows/PowerShell. ' +
                  'You MUST call the `write_file` tool instead: provide the file path and the FULL content as tool arguments. ' +
                  'Never use `echo >`, `cat >`, `printf >`, `tee`, or heredoc to create files.'
                )
              } else {
                hints.push(`Command failed. Try a different command syntax or PowerShell-compatible alternative.`)
              }
            }
          }
        }
        if (hints.length > 0) {
          systemContent += '\n\n[SYSTEM FIX REQUIRED: ' + hints.join(' | ') + ']'
        }
      }

      // In auto mode, nudge the LLM to keep trying when tools fail
      if (executionMode === 'auto' && hasToolErrors) {
        systemContent += '\n\n[SYSTEM: One or more tools failed. You are in automatic mode — do NOT give up or suggest alternatives to the user. Instead, try a different approach or alternative tool to accomplish the same goal. Keep executing.]'
      }

      const langName = i18n.language === 'vi' ? 'Vietnamese (Tiếng Việt)' : 'English'
      systemContent += `\n\n[MANDATORY: Your ENTIRE reply MUST be written in ${langName}. Do NOT use Chinese (中文), Japanese, or any other language. This rule overrides everything else.]`

      const toolResultMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'system',
        content: systemContent,
        timestamp: Date.now()
      }
      currentMessages = [...currentMessages, toolResultMsg]
      updateConversation(activeConversationId, {
        messages: currentMessages,
        updatedAt: Date.now()
      })

      // Continue the loop for LLM to process tool results
      shouldContinue = true
      setIsThinking(true)
      setThinkingContent('')
    }

    // Append source citations to the last assistant message if web sources were collected
    if (collectedSources.length > 0) {
      const lastAssistantIdx = currentMessages.map((m, i) => ({ m, i })).filter(({ m }) => m.role === 'assistant').pop()
      if (lastAssistantIdx) {
        const sourceBlock = '\n\n---\n**' + t('chat.sources', { defaultValue: 'Nguồn tham khảo' }) + ':**\n' +
          collectedSources.map((s, i) => `${i + 1}. [${s.title}](${s.url})`).join('\n')
        const updatedMsg = { ...currentMessages[lastAssistantIdx.i], content: currentMessages[lastAssistantIdx.i].content + sourceBlock }
        currentMessages = [...currentMessages.slice(0, lastAssistantIdx.i), updatedMsg, ...currentMessages.slice(lastAssistantIdx.i + 1)]
        updateConversation(activeConversationId, { messages: currentMessages, updatedAt: Date.now() })
      }
    }

    const traceTokenEstimate = Math.ceil(currentMessages.reduce((acc, message) => acc + message.content.length + (message.thinking?.length || 0), 0) / 3)
    const traceContextUsage = {
      usedTokens: traceTokenEstimate,
      totalTokens: ctxLimit,
      percent: Math.min(100, Math.round((traceTokenEstimate / ctxLimit) * 100)),
      isNearLimit: traceTokenEstimate / ctxLimit > 0.8
    }
    const traceSnapshot = buildExecutionTrace(
      useAppStore.getState().agentSteps,
      executionMode,
      traceContextUsage,
      t('chat.executionTrace', { defaultValue: 'Execution Trace' })
    )

    if (traceSnapshot) {
      const lastAssistantIdx = currentMessages.map((message, index) => ({ message, index })).filter(({ message }) => message.role === 'assistant').pop()
      if (lastAssistantIdx) {
        const updatedAssistant = { ...currentMessages[lastAssistantIdx.index], executionTrace: traceSnapshot }
        currentMessages = [
          ...currentMessages.slice(0, lastAssistantIdx.index),
          updatedAssistant,
          ...currentMessages.slice(lastAssistantIdx.index + 1)
        ]
        updateConversation(activeConversationId, { messages: currentMessages, updatedAt: Date.now() })
      }
    }

    clearAgentSteps()
    clearSubAgentTasks()
    setLiveExecutionTrace(null)

    if (pendingConversationTitle) {
      const { stepId, fallbackTitle, userMessage } = pendingConversationTitle
      runConversationNameAgent(
        providerConfig.baseUrl,
        providerConfig.provider,
        providerConfig.model,
        userMessage,
        i18n.language
      ).then((generatedTitle) => {
        const liveTitle = getLiveConversation()?.title || ''
        const cleanedTitle = sanitizeGeneratedConversationTitle(generatedTitle)
        const nextTitle = isRejectedGeneratedTitle(cleanedTitle, t('chat.newChat')) ? fallbackTitle : cleanedTitle
        const canOverwriteLiveTitle = !liveTitle || isDefaultConversationTitle(liveTitle, t('chat.newChat')) || liveTitle === fallbackTitle
        if (nextTitle && canOverwriteLiveTitle && nextTitle !== liveTitle) {
          useAppStore.getState().updateConversation(activeConversationId, { title: nextTitle, updatedAt: Date.now() })
        }
        useAppStore.getState().updateAgentStep(stepId, { status: 'done', detail: nextTitle || fallbackTitle || undefined })
      }).catch(() => {
        if (fallbackTitle) {
          useAppStore.getState().updateAgentStep(stepId, { status: 'done', detail: fallbackTitle })
          return
        }
        useAppStore.getState().updateAgentStep(stepId, { status: 'error' })
      })
    }

    setIsStreaming(false)
    setIsThinking(false)
    abortRef.current = null

    // Process queued messages (auto-pilot)
    const nextQueued = popQueuedMessage()
    if (nextQueued) {
      setTimeout(() => {
        handleSend(nextQueued.content, nextQueued.attachments)
      }, 500)
    }
  }, [activeConversationId, messages, providerConfig, updateConversation, setIsStreaming,
    workspacePath, workspacePermissions, executionMode, requestApproval, t, toolConfigs,
    isStreaming, addQueuedMessage, popQueuedMessage, addAgentStep, updateAgentStep,
    clearAgentSteps, clearSubAgentTasks, setRightSidebarVisible, addTerminalEntry, customRootDir,
    i18n.language, removeTodoPlan])

  const handleRetry = useCallback((errorMsgId: string) => {
    if (!activeConversationId) return
    // Remove the error message and resend the last user message
    const errorIdx = messages.findIndex((m) => m.id === errorMsgId)
    if (errorIdx < 0) return
    const withoutError = messages.slice(0, errorIdx)
    const lastUserMsg = [...withoutError].reverse().find((m) => m.role === 'user')
    if (!lastUserMsg) return
    updateConversation(activeConversationId, { messages: withoutError, updatedAt: Date.now() })
    handleSend(lastUserMsg.content, lastUserMsg.attachments)
  }, [activeConversationId, messages, updateConversation, handleSend])

  const handleStop = () => {
    abortRef.current?.abort()
    setIsStreaming(false)
    setIsThinking(false)
  }

  // Context estimation
  const totalChars = messages.reduce((acc, m) => acc + m.content.length + (m.thinking?.length || 0), 0)
  const estimatedTokens = Math.ceil(totalChars / 3)
  const contextLimit = providerConfig.detectedContextWindow ?? 32768
  const activeContextLimit = providerConfig.contextWindow ?? contextLimit
  const contextPercent = Math.min(100, Math.round((estimatedTokens / activeContextLimit) * 100))
  const isNearLimit = contextPercent > 80

  useEffect(() => {
    const trace = buildExecutionTrace(
      agentSteps,
      executionMode,
      {
        usedTokens: estimatedTokens,
        totalTokens: activeContextLimit,
        percent: contextPercent,
        isNearLimit
      },
      t('chat.executionTrace', { defaultValue: 'Execution Trace' }),
      agentSteps.length > 0 ? `${agentSteps.filter((step) => step.status === 'done').length}/${filterVisibleAgentSteps(agentSteps).length || agentSteps.length} steps complete` : undefined
    )
    setLiveExecutionTrace(trace)
  }, [activeContextLimit, agentSteps, executionMode, estimatedTokens, contextPercent, isNearLimit, t])

  const contextUsageBar = (
    <div className={styles.contextStrip}>
      <div className={styles.contextHeader}>
        <span className={styles.contextTitle}>{t('chat.context')}</span>
        <span className={styles.contextNumbers}>{estimatedTokens.toLocaleString()}/{activeContextLimit.toLocaleString()} {t('chat.tokens')}</span>
      </div>
      <div className={styles.contextBar}>
        <div
          className={`${styles.contextFill} ${isNearLimit ? styles.contextFillWarn : ''}`}
          style={{ width: `${Math.max(contextPercent, contextPercent === 0 ? 0 : 4)}%` }}
        />
      </div>
      <div className={styles.contextFooter}>
        {isNearLimit ? <span className={`${styles.contextBadge} ${styles.contextBadgeWarn}`}>{t('chat.nearLimit')}</span> : null}
      </div>
    </div>
  )

  const handleCompact = useCallback(async () => {
    if (!activeConversationId || messages.length < 4 || !providerConfig.model || compactingRef.current) return
    const keep = 6
    if (messages.length <= keep) return

    compactingRef.current = true
    const compactStepId = crypto.randomUUID()
    addAgentStep({
      id: compactStepId,
      type: 'subagent',
      label: 'System: Compact',
      status: 'running',
      timestamp: Date.now()
    })

    try {
      const summary = await runCompactAgent(
        providerConfig.baseUrl,
        providerConfig.provider,
        providerConfig.model,
        messages.map((message) => ({ role: message.role, content: message.content })),
        i18n.language
      )

      const compacted = [{
        id: crypto.randomUUID(),
        role: 'system' as const,
        content: `[Conversation summary]\n${summary}`,
        timestamp: Date.now()
      }, ...messages.slice(-keep)]

      updateConversation(activeConversationId, { messages: compacted, updatedAt: Date.now() })
      updateAgentStep(compactStepId, { status: 'done', detail: summary.slice(0, 120) || undefined })
    } catch {
      updateAgentStep(compactStepId, { status: 'error' })
    } finally {
      compactingRef.current = false
    }
  }, [activeConversationId, addAgentStep, i18n.language, messages, providerConfig.baseUrl, providerConfig.model, providerConfig.provider, updateAgentStep, updateConversation])

  // Auto-compact when near limit in auto mode
  useEffect(() => {
    if (executionMode === 'auto' && isNearLimit && !isStreaming && messages.length > 10) {
      void handleCompact()
    }
  }, [executionMode, handleCompact, isNearLimit, isStreaming, messages.length])

  // Welcome screen when no messages
  if (activeConversation && messages.length === 0) {
    return (
      <div className={styles.panel}>
        {activePlan && activePlan.items.length > 0 && <TodoPanel plan={activePlan} />}
        <div className={styles.welcome}>
          <div className={styles.welcomeLogo}>
            <Text as="h1" size="2xl" weight="bold" color="primary">Acnoryx</Text>
          </div>
          <Text as="p" size="lg" color="secondary" align="center">
            {t('chat.welcomeMessage')}
          </Text>
          <div className={styles.welcomeHints}>
            <Text size="sm" color="tertiary">{t('chat.welcomeHint')}</Text>
          </div>
          {workspacePath && (
            <div className={styles.workspaceIndicator}>
              <Text size="xs" color="tertiary" mono>{workspacePath}</Text>
            </div>
          )}
        </div>
        <ChatInput
          onSend={handleSend}
          onStop={handleStop}
          isStreaming={isStreaming}
          disabled={!providerConfig.model}
          statusSlot={contextUsageBar}
        />
      </div>
    )
  }

  if (!activeConversation) {
    const handleStart = () => {
      const newConv = {
        id: crypto.randomUUID(),
        title: `${t('chat.newChat')} ${conversations.length + 1}`,
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
      addConversation(newConv)
    }

    return (
      <div className={styles.panel}>
        <div className={styles.landingEmpty}>
          <div className={styles.landingLottie}>
            <Lottie animationData={logoAnimation} loop style={{ width: 160, height: 160 }} />
          </div>
          <Text as="h1" size="2xl" weight="bold" color="primary" align="center">Acnoryx</Text>
          <Text size="md" color="secondary" align="center">{t('chat.readyMessage')}</Text>
          <Button variant="primary" onClick={handleStart} style={{ marginTop: 8 }}>
            {t('chat.startButton')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.panel}>
      {activePlan && activePlan.items.length > 0 && <TodoPanel plan={activePlan} />}

      {/* Chat title header */}
      <ChatTitleHeader
        title={activeConversation.title}
        onRename={(newTitle) => activeConversationId && updateConversation(activeConversationId, { title: newTitle, updatedAt: Date.now() })}
        canCompact={messages.length > 8}
        onCompact={handleCompact}
        compactHighlighted={isNearLimit}
      />

      <div className={styles.messages}>
        {messages.map((msg) => (
          <div key={msg.id}>
            {msg.role === 'assistant' && msg.thinking && (
              <ThinkingBlock
                content={msg.thinking}
                duration={msg.thinkingDuration}
                isThinking={false}
              />
            )}
            {msg.role === 'assistant' && msg.executionTrace && (
              <ExecutionTraceBlock trace={msg.executionTrace} />
            )}
            <ChatBubble message={msg} />
            {/* Screenshot/image attachments */}
            {msg.attachments && msg.attachments.filter((a) => a.dataUrl && a.type.startsWith('image/')).length > 0 && (
              <div className={styles.screenshotRow}>
                {msg.attachments.filter((a) => a.dataUrl && a.type.startsWith('image/')).map((att) => (
                  <button
                    key={att.id}
                    className={styles.screenshotThumb}
                    onClick={() => setScreenshotModal(att.dataUrl || null)}
                    title={att.name}
                  >
                    <img src={att.dataUrl} alt={att.name} />
                    <ImageIcon size={10} className={styles.screenshotIcon} />
                  </button>
                ))}
              </div>
            )}
            {msg.error && (
              <div className={styles.errorRow}>
                <AlertCircle size={14} />
                <Text size="xs" color="error">{msg.error.message}</Text>
                {msg.error.retryable && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => handleRetry(msg.id)}
                  >
                    <RefreshCw size={12} />
                    {t('chat.retry')}
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
        {isThinking && (
          <ThinkingBlock content={thinkingContent} isThinking={true} />
        )}
        {liveExecutionTrace && (
          <ExecutionTraceBlock trace={liveExecutionTrace} isLive={true} />
        )}

        {/* Queued messages */}
        {queuedMessages.length > 0 && (
          <div className={styles.queuedSection}>
            {queuedMessages.map((qm: QueuedMessage) => (
              <div key={qm.id} className={styles.queuedMessage}>
                <span className={styles.queuedLabel}>{t('chat.queued')}</span>
                <span className={styles.queuedContent}>{qm.content.slice(0, 80)}{qm.content.length > 80 ? '...' : ''}</span>
              </div>
            ))}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {contextUsageBar}
      <ChatInput
        onSend={handleSend}
        onStop={handleStop}
        isStreaming={isStreaming}
        disabled={!providerConfig.model}
        statusSlot={contextUsageBar}
      />
      {pendingApproval && (
        <ToolApprovalModal
          toolCalls={pendingApproval.toolCalls}
          onApprove={handleApprove}
          onDeny={handleDeny}
        />
      )}

      {/* Screenshot modal */}
      {screenshotModal && (
        <div className={styles.screenshotModalOverlay} onClick={() => setScreenshotModal(null)}>
          <div className={styles.screenshotModalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.screenshotModalHeader}>
              <Text size="sm" weight="medium">{t('chat.screenshot')}</Text>
              <div className={styles.screenshotModalActions}>
                <a href={screenshotModal} download={`screenshot_${Date.now()}.png`} className={styles.downloadBtn}>
                  {t('chat.download')}
                </a>
                <button onClick={() => setScreenshotModal(null)} className={styles.closeModalBtn}><X size={16} /></button>
              </div>
            </div>
            <img src={screenshotModal} alt="Screenshot" className={styles.screenshotFull} />
          </div>
        </div>
      )}
    </div>
  )
}
