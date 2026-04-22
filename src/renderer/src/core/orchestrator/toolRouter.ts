import type { ToolMetadata, ToolResultEnvelope, WorkerRole } from '@shared/contracts'
import { TOOL_ACCESS_BY_ROLE, TOOL_REGISTRY } from '@shared/tooling'

type TaskKind =
  | 'context'
  | 'plan'
  | 'browser'
  | 'folder'
  | 'verify'
  | 'summarize'

const TASK_TOOL_ORDER: Record<TaskKind, string[]> = {
  context: ['build_agent_context_pack'],
  plan: ['create_plan'],
  browser: ['browser_open_tab', 'browser_pick_element'],
  folder: ['import_folder_attachment'],
  verify: ['verify_final_response'],
  summarize: ['build_agent_context_pack']
}

export function routeToolForTask(role: WorkerRole, taskKind: TaskKind): ToolMetadata | null {
  const allowed = new Set(TOOL_ACCESS_BY_ROLE[role] || [])
  const candidates = TASK_TOOL_ORDER[taskKind]
  for (const toolId of candidates) {
    if (allowed.has(toolId)) {
      return TOOL_REGISTRY.find((tool) => tool.id === toolId) || null
    }
  }
  return null
}

export function normalizeToolResult(input: {
  toolName: string
  summary: string
  status?: ToolResultEnvelope['status']
  artifacts?: string[]
  warnings?: string[]
  errors?: string[]
  structuredOutput?: Record<string, unknown>
  nextRecommendedAction?: string
  failureClass?: ToolResultEnvelope['failureClass']
}): ToolResultEnvelope {
  return {
    toolName: input.toolName,
    status: input.status || 'success',
    summary: input.summary,
    structuredOutput: input.structuredOutput,
    artifacts: input.artifacts || [],
    warnings: input.warnings || [],
    errors: input.errors || [],
    nextRecommendedAction: input.nextRecommendedAction,
    failureClass: input.failureClass
  }
}
