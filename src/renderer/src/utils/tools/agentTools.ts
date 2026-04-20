/**
 * Sub-agent tool executors — agent_plan, agent_memory, agent_search_messages,
 * agent_compact, agent_history, agent_summary_web, agent_research, agent_browser, agent_workspace
 *
 * These run the sub-agent inline and return real results.
 * Progress is tracked via the Zustand store (agentSteps).
 */
import type { ToolCall, ToolResult, SubAgentType, SubAgentToolStep } from '@/types'
import { runSubAgent, SUB_AGENT_DEFS } from '@/utils/subAgents'
import { useAppStore } from '@/stores/appStore'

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

  // Build user message from call arguments
  const userMessage = (call.arguments.query as string)
    || (call.arguments.task as string)
    || (call.arguments.message as string)
    || (call.arguments.task_description as string)
    || JSON.stringify(call.arguments)
  const context = (call.arguments.context as string) || undefined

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
    store.updateAgentStep(stepId, { status: 'done' })
    store.updateSubAgentTask(stepId, { status: 'done', result, duration: (Date.now() - subAgentTask.timestamp) / 1000 })

    // Dispatch plan events if this was a plan agent (tools inside sub-agent fire their own events)
    return { toolCallId: call.id, name: call.name, result: result || '(sub-agent completed with no output)', success: true }
  } catch (err) {
    store.updateAgentStep(stepId, { status: 'error' })
    store.updateSubAgentTask(stepId, { status: 'error' })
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
