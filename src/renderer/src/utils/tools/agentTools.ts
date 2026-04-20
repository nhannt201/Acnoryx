/**
 * Sub-agent tool executors — agent_plan, agent_memory, agent_search_messages,
 * agent_compact, agent_history, agent_summary_web, agent_research, agent_browser, agent_workspace, agent_folder
 *
 * These run the sub-agent inline and return real results.
 * Progress is tracked via the Zustand store (agentSteps).
 */
import type { ToolCall, ToolResult, SubAgentType, SubAgentToolStep } from '@/types'
import { runSubAgent, SUB_AGENT_DEFS } from '@/utils/subAgents'
import { useAppStore } from '@/stores/appStore'

async function buildBrowserContext(agentType: SubAgentType): Promise<{ activeTabUrl?: string; text?: string }> {
  if (!['research', 'browser', 'summary_web'].includes(agentType)) return {}

  const store = useAppStore.getState()
  const browserTabs = store.browserTabs
  const activeTabId = store.activeBrowserTab || browserTabs[browserTabs.length - 1]?.id
  const activeTab = browserTabs.find((tab) => tab.id === activeTabId)

  if (browserTabs.length === 0) return {}

  const parts: string[] = [
    'Existing browser tabs:',
    ...browserTabs.map((tab, index) => `- ${index + 1}. [${tab.id}] ${tab.title || tab.url} -> ${tab.url}`)
  ]

  if (activeTabId) {
    parts.push(`Active browser tab id: ${activeTabId}`)
  }

  if (activeTab?.url) {
    parts.push(`Active browser URL: ${activeTab.url}`)
  }

  if (activeTabId) {
    try {
      const dom = await window.api.tools.browserDom(undefined, activeTabId)
      if (dom) parts.push(`Active browser DOM snapshot:\n${dom.slice(0, 6000)}`)
    } catch {
      // ignore DOM capture failures
    }
  }

  return { activeTabUrl: activeTab?.url, text: parts.join('\n\n') }
}

function buildSubAgentUserMessage(call: ToolCall, agentType: SubAgentType, activeTabUrl?: string): string {
  const args = call.arguments || {}
  const primaryText = [
    args.request,
    args.query,
    args.task,
    args.message,
    args.task_description,
    args.content,
    args.focus,
    args.topic,
    args.action,
    args.url
  ].find((value): value is string => typeof value === 'string' && value.trim().length > 0)

  if (agentType === 'summary_web') {
    const targetUrl = (args.url as string | undefined) || activeTabUrl
    const focus = args.focus as string | undefined
    const providedContent = args.content as string | undefined
    return [
      'Summarise this web content.',
      targetUrl ? `Target URL: ${targetUrl}` : null,
      focus ? `Focus: ${focus}` : null,
      providedContent ? `Provided content:\n${providedContent}` : null,
      !targetUrl && !providedContent && primaryText ? `Task: ${primaryText}` : null
    ].filter(Boolean).join('\n') || JSON.stringify(args)
  }

  if (agentType === 'research') {
    const targetUrl = (args.url as string | undefined) || activeTabUrl
    const focus = (args.focus as string | undefined) || primaryText
    return [
      'Research this topic using the current browser context first.',
      focus ? `Research focus: ${focus}` : null,
      targetUrl ? `Preferred starting URL: ${targetUrl}` : null,
      args.query && args.query !== focus ? `Extra query: ${args.query as string}` : null
    ].filter(Boolean).join('\n')
  }

  if (agentType === 'browser') {
    const targetUrl = (args.url as string | undefined) || activeTabUrl
    return [
      primaryText || 'Use the browser tools to complete the requested task.',
      targetUrl ? `Start from URL: ${targetUrl}` : null
    ].filter(Boolean).join('\n')
  }

  return primaryText || JSON.stringify(args)
}

async function executeAgentTool(
  call: ToolCall,
  agentType: SubAgentType,
  workspacePath: string | null
): Promise<ToolResult> {
  const store = useAppStore.getState()
  const { providerConfig } = store
  const def = SUB_AGENT_DEFS[agentType]

  if (!providerConfig.model || !providerConfig.baseUrl) {
    return { toolCallId: call.id, name: call.name, result: 'Error: No model configured', success: false }
  }

  // Create a visible agent step for the sub-agent
  const stepId = crypto.randomUUID()
  const subAgentTask = {
    id: stepId,
    type: agentType,
    label: def?.label || agentType,
    status: 'running' as const,
    toolSteps: [] as SubAgentToolStep[],
    collapsed: false,
    timestamp: Date.now()
  }

  store.addAgentStep({
    id: stepId,
    type: 'subagent',
    label: `Sub-agent: ${def?.label || agentType}`,
    status: 'running',
    timestamp: Date.now(),
    subAgentTask
  })

  // Also track in sub-agent tasks
  store.addSubAgentTask(subAgentTask)

  const browserContext = await buildBrowserContext(agentType)
  const userMessage = buildSubAgentUserMessage(call, agentType, browserContext.activeTabUrl)
  const contextParts = [
    typeof call.arguments.context === 'string' ? call.arguments.context : null,
    browserContext.text || null
  ].filter((value): value is string => !!value)
  const context = contextParts.length > 0 ? contextParts.join('\n\n') : undefined

  try {
    const { result, toolSteps } = await runSubAgent(agentType, {
      baseUrl: providerConfig.baseUrl,
      provider: providerConfig.provider,
      model: providerConfig.model,
      workspacePath,
      userMessage,
      context,
      language: document.documentElement.lang || 'en',
      onToolStep: (step: SubAgentToolStep) => {
        if (step.toolName.startsWith('browser_') || step.toolName.startsWith('web_')) {
          store.setRightSidebarVisible(true)
          store.setBrowserVisible(true)
        }

        // Update sub-agent task with new tool step progress
        const currentTask = useAppStore.getState().subAgentTasks.find((t) => t.id === stepId)
        if (currentTask) {
          const existingIdx = currentTask.toolSteps.findIndex((s) => s.id === step.id)
          const updatedSteps = existingIdx >= 0
            ? currentTask.toolSteps.map((s) => s.id === step.id ? step : s)
            : [...currentTask.toolSteps, step]
          const updated = { ...currentTask, toolSteps: updatedSteps }
          store.updateSubAgentTask(stepId, { toolSteps: updatedSteps })
          store.updateAgentStep(stepId, { subAgentTask: updated })
        }
      }
    })

    // Mark complete
    const completedTask = useAppStore.getState().subAgentTasks.find((t) => t.id === stepId)
    store.updateAgentStep(stepId, {
      status: 'done',
      detail: result.slice(0, 120) || undefined,
      ...(completedTask ? { subAgentTask: { ...completedTask, collapsed: true } } : {})
    })
    store.updateSubAgentTask(stepId, { status: 'done', result, duration: (Date.now() - subAgentTask.timestamp) / 1000, collapsed: true })

    // Dispatch plan events if this was a plan agent (tools inside sub-agent fire their own events)
    return { toolCallId: call.id, name: call.name, result: result || '(sub-agent completed with no output)', success: true }
  } catch (err) {
    const failedTask = useAppStore.getState().subAgentTasks.find((t) => t.id === stepId)
    store.updateAgentStep(stepId, {
      status: 'error',
      ...(failedTask ? { subAgentTask: { ...failedTask, collapsed: true } } : {})
    })
    store.updateSubAgentTask(stepId, { status: 'error', collapsed: true })
    return { toolCallId: call.id, name: call.name, result: `Sub-agent error: ${err instanceof Error ? err.message : String(err)}`, success: false }
  }
}

export const AGENT_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  agent_plan: async (c, ws) => executeAgentTool(c, 'plan', ws),
  agent_memory: async (c, ws) => executeAgentTool(c, 'memory', ws),
  agent_search_messages: async (c, ws) => executeAgentTool(c, 'search_message', ws),
  agent_compact: async (c, ws) => executeAgentTool(c, 'compact', ws),
  agent_history: async (c, ws) => executeAgentTool(c, 'history', ws),
  agent_summary_web: async (c, ws) => executeAgentTool(c, 'summary_web', ws),
  agent_research: async (c, ws) => executeAgentTool(c, 'research', ws),
  agent_browser: async (c, ws) => executeAgentTool(c, 'browser', ws),
  agent_workspace: async (c, ws) => executeAgentTool(c, 'workspace', ws),
  agent_folder: async (c, ws) => executeAgentTool(c, 'folder', ws),
  // Legacy
  spawn_subagent: async (c, ws) => {
    const taskDesc = (c.arguments.task_description as string) || ''
    const context = (c.arguments.context as string) || ''
    return executeAgentTool(
      { ...c, arguments: { query: taskDesc, context } },
      'workspace',
      ws
    )
  }
}
