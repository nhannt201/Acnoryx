/**
 * Memory tool executors — save_memory, read_memory, log_attempt
 */
import type { ToolCall, ToolResult } from '@/types'

export async function executeSaveMemory(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const key = call.arguments.key as string
  const value = call.arguments.value as string
  const result = await window.api.tools.saveMemory(workspacePath, key, value)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeReadMemory(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const key = (call.arguments.key as string) || undefined
  const result = await window.api.tools.readMemory(workspacePath, key)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeLogAttempt(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const task = call.arguments.task as string
  const approach = call.arguments.approach as string
  const error = call.arguments.error as string
  const lesson = call.arguments.lesson as string
  const result = await window.api.tools.logAttempt(workspacePath, task, approach, error, lesson)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeSaveGlobalMemory(call: ToolCall): Promise<ToolResult> {
  const key = call.arguments.key as string
  const value = call.arguments.value as string
  window.dispatchEvent(new CustomEvent('acnoryx:save-global-memory', { detail: { key, value } }))
  return { toolCallId: call.id, name: call.name, result: `Saved to global memory: ${key}`, success: true }
}

export async function executeReadGlobalMemory(call: ToolCall): Promise<ToolResult> {
  const key = (call.arguments.key as string) || undefined
  const memData = localStorage.getItem('acnoryx-global-memory')
  const entries = memData ? JSON.parse(memData) : []
  let result: string
  if (key) {
    const found = entries.find((e: { key: string }) => e.key === key)
    result = found ? found.value : `(no global memory entry for key: ${key})`
  } else {
    result = entries.length > 0
      ? entries.map((e: { key: string; value: string }) => `${e.key}: ${e.value.slice(0, 100)}`).join('\n')
      : '(no global memory entries)'
  }
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeSearchChatHistory(call: ToolCall): Promise<ToolResult> {
  const query = call.arguments.query as string
  const limit = (call.arguments.limit as number) || 5
  const convData = localStorage.getItem('acnoryx-conversations')
  const conversations = convData ? JSON.parse(convData) : []
  const results: string[] = []
  const queryLower = query.toLowerCase()

  for (const conv of conversations) {
    if (results.length >= limit) break
    for (const msg of (conv.messages || [])) {
      if (results.length >= limit) break
      if (msg.content && msg.content.toLowerCase().includes(queryLower)) {
        results.push(
          `[${conv.title}] (${msg.role}): ${msg.content.slice(0, 200)}${msg.content.length > 200 ? '...' : ''}`
        )
      }
    }
  }

  const result = results.length > 0
    ? results.join('\n---\n')
    : `No matches found for "${query}"`

  return { toolCallId: call.id, name: call.name, result, success: true }
}

export const MEMORY_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  save_memory: executeSaveMemory,
  read_memory: executeReadMemory,
  log_attempt: executeLogAttempt,
  save_global_memory: (call) => executeSaveGlobalMemory(call),
  read_global_memory: (call) => executeReadGlobalMemory(call),
  search_chat_history: (call) => executeSearchChatHistory(call)
}
