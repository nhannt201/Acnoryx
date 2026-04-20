/**
 * Plan tool executors — create_plan, update_plan, add_plan_item, update_plan_item, remove_plan_item
 * These dispatch CustomEvents that ChatPanel listens to.
 */
import type { ToolCall, ToolResult } from '@/types'

export async function executeCreatePlan(call: ToolCall): Promise<ToolResult> {
  const title = call.arguments.title as string
  const tasks = call.arguments.tasks as Array<{ title: string; children?: unknown[]; parallel?: boolean }>
  window.dispatchEvent(new CustomEvent('acnoryx:create-plan', { detail: { title, tasks } }))
  return { toolCallId: call.id, name: call.name, result: `Plan created: "${title}" with ${tasks.length} tasks`, success: true }
}

export async function executeUpdatePlan(call: ToolCall): Promise<ToolResult> {
  const title = (call.arguments.title as string) || undefined
  const reason = call.arguments.reason as string
  const tasks = (call.arguments.tasks as unknown[]) || undefined
  const completed = typeof call.arguments.completed === 'boolean' ? call.arguments.completed as boolean : undefined
  window.dispatchEvent(new CustomEvent('acnoryx:update-plan', { detail: { title, reason, tasks, completed } }))
  return { toolCallId: call.id, name: call.name, result: `Plan updated: ${reason}`, success: true }
}

export async function executeAddPlanItem(call: ToolCall): Promise<ToolResult> {
  const title = call.arguments.title as string
  const parentId = (call.arguments.parent_id as string) || undefined
  const position = (call.arguments.position as number) ?? undefined
  window.dispatchEvent(new CustomEvent('acnoryx:add-plan-item', { detail: { title, parentId, position } }))
  return { toolCallId: call.id, name: call.name, result: `Plan item added: "${title}"`, success: true }
}

export async function executeUpdatePlanItem(call: ToolCall): Promise<ToolResult> {
  const itemId = call.arguments.item_id as string
  const status = call.arguments.status as string
  const title = (call.arguments.title as string) || undefined
  const message = (call.arguments.message as string) || undefined
  window.dispatchEvent(new CustomEvent('acnoryx:update-plan-item', { detail: { itemId, status, title, message } }))
  return { toolCallId: call.id, name: call.name, result: `Plan item ${itemId} → ${status}`, success: true }
}

export async function executeRemovePlanItem(call: ToolCall): Promise<ToolResult> {
  const itemId = call.arguments.item_id as string
  window.dispatchEvent(new CustomEvent('acnoryx:remove-plan-item', { detail: { itemId } }))
  return { toolCallId: call.id, name: call.name, result: `Plan item ${itemId} removed`, success: true }
}

// Legacy plan tools (kept for backward compat)
export async function executeUpdateTaskStatus(call: ToolCall): Promise<ToolResult> {
  const taskIndex = call.arguments.task_index as number
  const status = call.arguments.status as string
  const message = (call.arguments.message as string) || undefined
  window.dispatchEvent(new CustomEvent('acnoryx:update-task', { detail: { taskIndex, status, message } }))
  return { toolCallId: call.id, name: call.name, result: `Task ${taskIndex} → ${status}${message ? ': ' + message : ''}`, success: true }
}

export async function executeRevisePlan(call: ToolCall): Promise<ToolResult> {
  const reason = call.arguments.reason as string
  const failedApproach = call.arguments.failed_approach as string
  const newTasks = call.arguments.new_tasks as Array<{ title: string; subtasks?: string[]; parallel?: boolean }>
  window.dispatchEvent(new CustomEvent('acnoryx:revise-plan', { detail: { reason, failedApproach, newTasks } }))
  return { toolCallId: call.id, name: call.name, result: `Plan revised: ${reason}. New tasks: ${newTasks.length}`, success: true }
}

export const PLAN_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  create_plan: (c) => executeCreatePlan(c),
  update_plan: (c) => executeUpdatePlan(c),
  add_plan_item: (c) => executeAddPlanItem(c),
  update_plan_item: (c) => executeUpdatePlanItem(c),
  remove_plan_item: (c) => executeRemovePlanItem(c),
  // Legacy
  update_task_status: (c) => executeUpdateTaskStatus(c),
  revise_plan: (c) => executeRevisePlan(c)
}
