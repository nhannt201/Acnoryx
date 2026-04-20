import { useRef, useEffect, useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import Lottie from 'lottie-react'
import {
  AlertCircle, RefreshCw, Zap,
  ChevronDown, Check, Minimize2, Image as ImageIcon, X, Pencil
} from 'lucide-react'
import { ChatBubble, ChatInput, ThinkingBlock, ToolApprovalModal } from '@/components/molecules'
import { Badge, Button, Text } from '@/components/atoms'
import { TodoPanel } from '@/components/organisms/TodoPanel'
import { useAppStore } from '@/stores/appStore'
import { sendChatMessage, generateChatTitle, fetchModelCapabilities } from '@/utils/api'
import { buildSystemPrompt, getFilteredTools } from '@/utils/systemPrompt'
import { parseToolCalls, executeTool, toolRequiresPermission, formatToolResults } from '@/utils/toolExecutor'
import type { ChatMessage, ChatError, FileAttachment, ToolCall, ToolResult, AgentStep, QueuedMessage } from '@/types'
import styles from './ChatPanel.module.css'
import logoAnimation from '@/assets/lottie/logo-loading.json'

const MAX_AGENT_ITERATIONS = 25
const MAX_AUTO_NUDGES = 3

function ChatTitleHeader({ title, onRename }: { title: string; onRename: (t: string) => void }) {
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
  )
}

export function ChatPanel() {
  const { t, i18n } = useTranslation()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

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

  // Message queue
  const queuedMessages = useAppStore((s) => s.queuedMessages)
  const addQueuedMessage = useAppStore((s) => s.addQueuedMessage)
  const popQueuedMessage = useAppStore((s) => s.popQueuedMessage)

  // Global memory
  const addGlobalMemory = useAppStore((s) => s.addGlobalMemory)

  // Right sidebar
  const setRightSidebarVisible = useAppStore((s) => s.setRightSidebarVisible)
  const addTerminalEntry = useAppStore((s) => s.addTerminalEntry)
  const setBrowserVisible = useAppStore((s) => s.setBrowserVisible)
  const addBrowserTab = useAppStore((s) => s.addBrowserTab)
  const closeBrowserTab = useAppStore((s) => s.closeBrowserTab)
  const customRootDir = useAppStore((s) => s.customRootDir)

  const [thinkingContent, setThinkingContent] = useState('')
  const [thinkingDuration, setThinkingDuration] = useState(0)
  const [isThinking, setIsThinking] = useState(false)
  const [pendingApproval, setPendingApproval] = useState<{
    toolCalls: ToolCall[]
    resolve: (approved: ToolCall[]) => void
  } | null>(null)
  const [screenshotModal, setScreenshotModal] = useState<string | null>(null)
  const [stepsCollapsed, setStepsCollapsed] = useState(true)
  // Auto-expand steps panel when agent starts running; re-collapse when done
  useEffect(() => {
    if (isStreaming) setStepsCollapsed(false)
    else setStepsCollapsed(true)
  }, [isStreaming])

  const addTodoPlan = useAppStore((s) => s.addTodoPlan)
  const updateTodoPlan = useAppStore((s) => s.updateTodoPlan)

  const activeConversation = conversations.find((c) => c.id === activeConversationId)
  const messages = activeConversation?.messages || []
  // Per-conversation workspace: derived from conversation record
  const workspacePath = activeConversation?.workspacePath ?? null
  const activePlan = todoPlans.find((p) => p.conversationId === activeConversationId)

  // Auto-create workspace dir for this conversation if not yet set
  useEffect(() => {
    if (!activeConversationId) return
    if (activeConversation?.workspacePath) return
    ;(window as any).api?.ensureConversationWorkspace?.(activeConversationId, customRootDir).then((path: string) => {
      updateConversation(activeConversationId, { workspacePath: path })
    })
  }, [activeConversationId, customRootDir]) // eslint-disable-line react-hooks/exhaustive-deps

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

    const handleCreatePlan = (e: Event) => {
      const { title, tasks } = (e as CustomEvent).detail
      if (!activeConversationId) return
      const plan = {
        id: crypto.randomUUID(),
        title,
        items: buildPlanItems(tasks),
        createdAt: Date.now(),
        conversationId: activeConversationId
      }
      addTodoPlan(plan)
    }

    const handleUpdatePlan = (e: Event) => {
      const { title, reason, tasks } = (e as CustomEvent).detail
      if (!activePlan) return
      const updates: Record<string, unknown> = { revision: (activePlan.revision || 0) + 1, revisionReason: reason }
      if (title) updates.title = title
      if (tasks) updates.items = buildPlanItems(tasks)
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
        updateTodoPlan(activePlan.id, { items: addToParent(activePlan.items) })
      } else {
        const items = position != null
          ? [...activePlan.items.slice(0, position), newItem, ...activePlan.items.slice(position)]
          : [...activePlan.items, newItem]
        updateTodoPlan(activePlan.id, { items })
      }
    }

    const handleUpdatePlanItem = (e: Event) => {
      const { itemId, status, title, message } = (e as CustomEvent).detail
      if (!activePlan) return
      const updateItem = (items: import('@/types').PlanItem[]): import('@/types').PlanItem[] =>
        items.map(item => item.id === itemId
          ? { ...item, status, ...(title ? { title } : {}), ...(message ? { statusMessage: message } : {}) }
          : { ...item, children: updateItem(item.children) })
      updateTodoPlan(activePlan.id, { items: updateItem(activePlan.items) })
    }

    const handleRemovePlanItem = (e: Event) => {
      const { itemId } = (e as CustomEvent).detail
      if (!activePlan) return
      const removeItem = (items: import('@/types').PlanItem[]): import('@/types').PlanItem[] =>
        items.filter(item => item.id !== itemId).map(item => ({ ...item, children: removeItem(item.children) }))
      updateTodoPlan(activePlan.id, { items: removeItem(activePlan.items) })
    }

    // Legacy handlers
    const handleUpdateTask = (e: Event) => {
      const { taskIndex, status } = (e as CustomEvent).detail
      if (!activePlan) return
      const items = [...activePlan.items]
      if (items[taskIndex]) {
        items[taskIndex] = { ...items[taskIndex], status }
      }
      updateTodoPlan(activePlan.id, { items })
    }

    const handleRevisePlan = (e: Event) => {
      const { reason, newTasks } = (e as CustomEvent).detail
      if (!activePlan) return
      updateTodoPlan(activePlan.id, {
        items: buildPlanItems(newTasks || []),
        revision: (activePlan.revision || 0) + 1,
        revisionReason: reason
      })
    }

    const handleSpawnSubagent = (e: Event) => {
      const { taskIndex, taskDesc } = (e as CustomEvent).detail
      if (!activePlan) return
      const items = [...activePlan.items]
      if (items[taskIndex]) {
        items[taskIndex] = { ...items[taskIndex], status: 'in-progress', statusMessage: `Sub-agent: ${taskDesc.slice(0, 60)}` }
      }
      updateTodoPlan(activePlan.id, { items })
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
    window.addEventListener('acnoryx:spawn-subagent', handleSpawnSubagent)
    window.addEventListener('acnoryx:save-global-memory', handleSaveGlobalMemory)

    return () => {
      window.removeEventListener('acnoryx:create-plan', handleCreatePlan)
      window.removeEventListener('acnoryx:update-plan', handleUpdatePlan)
      window.removeEventListener('acnoryx:add-plan-item', handleAddPlanItem)
      window.removeEventListener('acnoryx:update-plan-item', handleUpdatePlanItem)
      window.removeEventListener('acnoryx:remove-plan-item', handleRemovePlanItem)
      window.removeEventListener('acnoryx:update-task', handleUpdateTask)
      window.removeEventListener('acnoryx:revise-plan', handleRevisePlan)
      window.removeEventListener('acnoryx:spawn-subagent', handleSpawnSubagent)
      window.removeEventListener('acnoryx:save-global-memory', handleSaveGlobalMemory)
    }
  }, [activeConversationId, activePlan, addTodoPlan, updateTodoPlan, addGlobalMemory])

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

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      timestamp: Date.now(),
      attachments: attachments && attachments.length > 0 ? attachments : undefined
    }

    let currentMessages = [...messages, userMsg]
    updateConversation(activeConversationId, {
      messages: currentMessages,
      updatedAt: Date.now()
    })

    // --- Auto-rename on first message (fire-and-forget, parallel with agent) ---
    // Moved to after first reply — see below in the agent loop final message section

    setIsStreaming(true)
    setIsThinking(true)
    setThinkingContent('')
    clearAgentSteps()

    const thinkingStart = Date.now()
    const abortController = new AbortController()
    abortRef.current = abortController

    // Guarantee workspace is initialised before the agent starts any file ops
    let effectiveWorkspace = workspacePath
    if (!effectiveWorkspace) {
      try {
        effectiveWorkspace = await (window as any).api?.ensureConversationWorkspace?.(activeConversationId, customRootDir) ?? null
        if (effectiveWorkspace) updateConversation(activeConversationId, { workspacePath: effectiveWorkspace })
      } catch { /* proceed without workspace — safePath will surface the error per-tool */ }
    }

    // Auto-detect context length if not already known
    let effectiveDetectedCtx = providerConfig.detectedContextWindow
    if (!effectiveDetectedCtx && providerConfig.model) {
      try {
        const caps = await fetchModelCapabilities(providerConfig.baseUrl, providerConfig.provider, providerConfig.model)
        if (caps.contextLength) {
          effectiveDetectedCtx = caps.contextLength
          // Persist to store so future sends don't re-fetch
          useAppStore.getState().setProviderConfig({
            detectedContextWindow: caps.contextLength,
            supportsTools: caps.supportsTools,
            supportsImages: caps.supportsImages
          })
        }
      } catch { /* ignore — will fall back to 32768 */ }
    }

    // Build system prompt with context
    const enabledTools = toolConfigs.filter((tc) => tc.enabled).map((tc) => tc.name)
    const ctxLimit = providerConfig.contextWindow ?? effectiveDetectedCtx ?? 32768
    const estTokens = Math.ceil(currentMessages.reduce((a, m) => a + m.content.length + (m.thinking?.length || 0), 0) / 3)
    const systemPrompt = buildSystemPrompt({
      workspacePath: effectiveWorkspace,
      permissions: workspacePermissions,
      executionMode,
      enabledTools,
      supportsTools: providerConfig.supportsTools,
      language: i18n.language,
      osPlatform: navigator.platform,
      contextUsed: estTokens,
      contextTotal: ctxLimit
    })

    // Agent loop
    let iteration = 0
    let shouldContinue = true
    let noToolNudgeCount = 0
    let totalToolsExecuted = 0
    const collectedSources: { url: string; title: string }[] = []
    let usedBrowserTools = false
    const sessionBrowserTabIds: string[] = []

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
        timestamp: Date.now()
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
                if (a.content) return `[File: ${a.name}]\n${a.content}`
                return `[Attached file: ${a.name} (${a.type}, ${(a.size / 1024).toFixed(1)}KB)]`
              })
              .join('\n\n')
            msgContent = `${msgContent}\n\n${fileDescriptions}`
          }
          return { role: m.role, content: msgContent }
        })

        const messagesWithSystem = [
          { role: 'system', content: systemPrompt },
          ...apiMessages
        ]

        // Prepare native tools if model supports them
        const apiOptions: { tools?: any[]; onToolCalls?: (calls: { name: string; arguments: Record<string, unknown> }[]) => void } = {}

        if (providerConfig.supportsTools) {
          const filteredToolDefs = getFilteredTools(enabledTools)
          apiOptions.tools = filteredToolDefs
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
          { ...apiOptions, contextWindow: providerConfig.contextWindow ?? effectiveDetectedCtx ?? undefined }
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

      // Auto-rename after the FIRST assistant reply using the user's first message as seed
      if (iteration === 1) {
        const convForRename = useAppStore.getState().conversations.find((c) => c.id === activeConversationId)
        const firstUserMsg = currentMessages.find((m) => m.role === 'user')
        // Check both English and translated variants for "New chat"
        const isDefaultTitle = convForRename?.title.match(/^(New chat|Cuộc trò chuyện mới)/i)
          || convForRename?.title.startsWith(t('chat.newChat'))
        if (convForRename && firstUserMsg && isDefaultTitle && providerConfig.model) {
          // Show a visible agent step for naming
          const namingStepId = crypto.randomUUID()
          addAgentStep({
            id: namingStepId,
            type: 'subagent',
            label: t('chat.namingConversation', { defaultValue: 'Naming conversation...' }),
            status: 'running',
            timestamp: Date.now()
          })
          const lang = i18n.language === 'vi' ? 'Vietnamese' : 'English'
          generateChatTitle(
            providerConfig.baseUrl, providerConfig.provider, providerConfig.model,
            firstUserMsg.content, lang
          ).then((title) => {
            const trimmed = title?.replace(/^["']+|["']+$/g, '').trim()
            if (trimmed && !trimmed.toLowerCase().startsWith('new chat')) {
              useAppStore.getState().updateConversation(activeConversationId, { title: trimmed })
            }
            useAppStore.getState().updateAgentStep(namingStepId, { status: 'done', detail: trimmed || undefined })
          }).catch(() => {
            useAppStore.getState().updateAgentStep(namingStepId, { status: 'error' })
          })
        }
      }

      // Check for tool calls: native (from API) + text-parsed (from response text)
      const textToolCalls = parseToolCalls(fullContent)
      const allToolCalls = [...nativeToolCalls, ...textToolCalls]
      if (allToolCalls.length === 0) {
        // Only auto-nudge when:
        //   1. We are in auto mode
        //   2. At least one tool already ran this session (we're in a real task, not a greeting)
        //   3. The response itself signals more work pending
        //   4. We haven't exceeded the nudge cap
        if (
          executionMode === 'auto' &&
          totalToolsExecuted > 0 &&
          noToolNudgeCount < MAX_AUTO_NUDGES &&
          looksLikeIncompleteTask(fullContent)
        ) {
          noToolNudgeCount++
          const nudgeMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'system',
            content: `[AUTO]: ${t('chat.autoContinue')}`,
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
      const allowedToolCalls = allToolCalls.filter((tc) => enabledTools.includes(tc.name))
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

      // Count executed tools so nudge logic knows we're in a real task
      totalToolsExecuted += toolsToExecute.length

      // Execute tools with step tracking
      const results: ToolResult[] = []
      for (const tc of toolsToExecute) {
        const toolStepId = crypto.randomUUID()
        const toolType = tc.name.startsWith('browser_') ? 'browser' as const : tc.name === 'run_command' ? 'terminal' as const : 'tool' as const
        addAgentStep({
          id: toolStepId,
          type: toolType,
          label: t(`chat.toolLabels.${tc.name}`, { defaultValue: tc.name.replace(/_/g, ' ') }),
          status: 'running',
          timestamp: Date.now(),
          detail: JSON.stringify(tc.arguments).slice(0, 100)
        })

        // Auto-open right sidebar for browser/terminal tools
        if (tc.name.startsWith('browser_')) {
          setRightSidebarVisible(true)
          setBrowserVisible(true)
        }
        if (tc.name === 'run_command') {
          setRightSidebarVisible(true)
        }

        const result = await executeTool(tc, effectiveWorkspace)
        results.push(result)
        updateAgentStep(toolStepId, { status: result.success ? 'done' : 'error' })

        // Track browser tabs for navigation tools
        if (result.success && (tc.name === 'browser_navigate' || tc.name === 'browser_new_tab')) {
          const url = tc.arguments.url as string
          // Extract title from result (format: "Navigated to: URL\nTitle: XXX\n...")
          const titleMatch = result.result.match(/Title:\s*(.+)/i)
          const tabId = crypto.randomUUID()
          addBrowserTab({
            id: tabId,
            url,
            title: titleMatch ? titleMatch[1].trim() : url
          })
          sessionBrowserTabIds.push(tabId)
        }

        // Track web search/scrape as browser activity — force sidebar visible
        if (result.success && (tc.name === 'web_search' || tc.name === 'web_scrape')) {
          usedBrowserTools = true
          setRightSidebarVisible(true)
          setBrowserVisible(true)
          const url = tc.name === 'web_search'
            ? `Search: ${tc.arguments.query as string}`
            : tc.arguments.url as string
          addBrowserTab({
            id: crypto.randomUUID(),
            url: tc.name === 'web_scrape' ? (tc.arguments.url as string) : `https://duckduckgo.com/?q=${encodeURIComponent(tc.arguments.query as string)}`,
            title: url.slice(0, 60)
          })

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

      // Language enforcement reminder — injected every continuation to prevent language drift
      const langName = i18n.language === 'vi' ? 'Vietnamese (Tiếng Việt)' : 'English'
      systemContent += `\n\n[MANDATORY: Your ENTIRE reply MUST be written in ${langName}. Do NOT use Chinese (中文), Japanese, or any other language. This rule overrides everything else.]`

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

    // Close all browser tabs opened during this session, then hide the sidebar
    if (sessionBrowserTabIds.length > 0 || usedBrowserTools) {
      sessionBrowserTabIds.forEach((id) => closeBrowserTab(id))
      setBrowserVisible(false)
      setRightSidebarVisible(false)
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
    clearAgentSteps, setRightSidebarVisible, addTerminalEntry, setBrowserVisible, addBrowserTab, closeBrowserTab])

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
  const contextLimit = providerConfig.contextWindow ?? providerConfig.detectedContextWindow ?? 32768
  const contextPercent = Math.min(100, Math.round((estimatedTokens / contextLimit) * 100))
  const isNearLimit = contextPercent > 80

  const handleCompact = useCallback(() => {
    if (!activeConversationId || messages.length < 4) return
    const keep = 6
    if (messages.length <= keep) return
    const compacted = messages.slice(0, 1).concat(
      [{
        id: crypto.randomUUID(),
        role: 'system' as const,
        content: `[Context compacted: ${messages.length - keep - 1} messages summarized]`,
        timestamp: Date.now()
      }],
      messages.slice(-keep)
    )
    updateConversation(activeConversationId, { messages: compacted, updatedAt: Date.now() })
  }, [activeConversationId, messages, updateConversation])

  // Auto-compact when near limit in auto mode
  useEffect(() => {
    if (executionMode === 'auto' && isNearLimit && isStreaming && messages.length > 10) {
      handleCompact()
    }
  }, [executionMode, isNearLimit, isStreaming])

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
      />

      {/* Context bar — compact button only visible when there's enough history to compact */}
      <div className={styles.contextBar}>
        <span className={styles.contextLabel}>{t('chat.context')}</span>
        <div className={styles.tokenBar}>
          <div
            className={`${styles.tokenFill} ${isNearLimit ? styles.tokenWarning : ''}`}
            style={{ width: `${contextPercent}%` }}
          />
        </div>
        <span className={`${styles.tokenText} ${isNearLimit ? styles.tokenTextWarn : ''}`}>
          ~{estimatedTokens.toLocaleString()}/{(contextLimit / 1000).toFixed(0)}k
        </span>
        {isNearLimit && (
          <Badge size="xs" variant="warning">{t('chat.nearLimit')}</Badge>
        )}
        {messages.length > 8 && (
          <button className={styles.compactBtn} onClick={handleCompact} title={t('chat.compact')}>
            <Minimize2 size={12} /> {t('chat.compact')}
          </button>
        )}
      </div>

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

      {/* Agent steps — pinned above input, collapsed by default, expands while streaming */}
      {agentSteps.filter((s: AgentStep) => s.type !== 'thinking').length > 0 && (
        <div className={styles.stepsPanel}>
          <button className={styles.stepsToggle} onClick={() => setStepsCollapsed((v) => !v)}>
            <Zap size={12} />
            <span>{t('chat.agentSteps')} ({agentSteps.filter((s: AgentStep) => s.type !== 'thinking' && s.status === 'done').length}/{agentSteps.filter((s: AgentStep) => s.type !== 'thinking').length})</span>
            <ChevronDown size={12} className={stepsCollapsed ? styles.rotated : ''} />
          </button>
          {!stepsCollapsed && (
            <div className={styles.stepsList} ref={(el) => { if (el) el.scrollTop = el.scrollHeight }}>
              {agentSteps.filter((s: AgentStep) => s.type !== 'thinking').map((step: AgentStep) => (
                <div key={step.id} className={`${styles.stepItem} ${styles[`step_${step.status}`]} ${step.status === 'running' ? styles.stepItemActive : ''}`}>
                  <div className={styles.stepHeader}>
                    {step.status === 'done' ? <Check size={10} /> : step.status === 'error' ? <AlertCircle size={10} /> : <Zap size={10} className={styles.stepRunning} />}
                    <span className={styles.stepLabel}>{step.label}</span>
                    {step.detail && <span className={styles.stepDetail}>{step.detail}</span>}
                    {step.subAgentTask && step.subAgentTask.toolSteps.length > 0 && (
                      <button className={styles.subTaskToggle} onClick={(e) => { e.stopPropagation(); const el = (e.currentTarget.parentElement?.nextElementSibling as HTMLElement); if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none' }}>
                        <ChevronDown size={10} />
                      </button>
                    )}
                  </div>
                  {step.subAgentTask && step.subAgentTask.toolSteps.length > 0 && (
                    <div className={styles.subTasksList}>
                      {step.subAgentTask.toolSteps.map((sub) => (
                        <div key={sub.id} className={`${styles.subTaskItem} ${styles[`step_${sub.status}`]}`}>
                          <span className={styles.subTaskLabel}>
                            {sub.status === 'done' ? <Check size={8} /> : sub.status === 'error' ? <AlertCircle size={8} /> : <Zap size={8} className={styles.stepRunning} />}
                            {sub.label}
                          </span>
                          {sub.detail && <span className={styles.subTaskResult}>{sub.detail.slice(0, 100)}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ChatInput
        onSend={handleSend}
        onStop={handleStop}
        isStreaming={isStreaming}
        disabled={!providerConfig.model}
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
