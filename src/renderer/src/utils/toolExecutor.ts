/**
 * Tool execution engine for Acnoryx agent.
 * Parses tool calls from LLM responses and dispatches to modular executors.
 */
import type { ToolCall, ToolResult, WorkspacePermissions } from '@/types'
import { ALL_TOOLS } from '@/utils/tools'

/**
 * Parse tool calls from LLM text response.
 * Supports: ```tool_call\n{...}\n```, <tool_call>{...}</tool_call>, and native JSON format.
 */
export function parseToolCalls(content: string): ToolCall[] {
  const calls: ToolCall[] = []

  // Pattern 1: ```tool_call\n{...}\n```
  const codeBlockRegex = /```tool_call\s*\n([\s\S]*?)\n```/g
  let match: RegExpExecArray | null
  while ((match = codeBlockRegex.exec(content)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim())
      if (parsed.name) {
        calls.push({ id: crypto.randomUUID(), name: parsed.name, arguments: parsed.arguments || {} })
      }
    } catch { /* skip malformed */ }
  }

  // Pattern 2: <tool_call>{...}</tool_call>
  const tagRegex = /<tool_call>([\s\S]*?)<\/tool_call>/g
  while ((match = tagRegex.exec(content)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim())
      if (parsed.name) {
        calls.push({ id: crypto.randomUUID(), name: parsed.name, arguments: parsed.arguments || {} })
      }
    } catch { /* skip malformed */ }
  }

  // Pattern 3: Native tool_calls JSON
  const nativeRegex = /\{"tool_calls"\s*:\s*\[([\s\S]*?)\]\s*\}/g
  while ((match = nativeRegex.exec(content)) !== null) {
    try {
      const wrapper = JSON.parse(match[0])
      if (Array.isArray(wrapper.tool_calls)) {
        for (const tc of wrapper.tool_calls) {
          const fn = tc.function || tc
          if (fn.name) {
            calls.push({
              id: crypto.randomUUID(),
              name: fn.name,
              arguments: typeof fn.arguments === 'string' ? JSON.parse(fn.arguments) : (fn.arguments || {})
            })
          }
        }
      }
    } catch { /* skip */ }
  }

  return calls
}

/**
 * Execute a single tool call via the modular tool registry.
 */
export async function executeTool(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const executor = ALL_TOOLS[call.name]
  if (!executor) {
    return { toolCallId: call.id, name: call.name, result: `Unknown tool: ${call.name}`, success: false }
  }

  try {
    return await executor(call, workspacePath)
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      result: `Tool error: ${err instanceof Error ? err.message : String(err)}`,
      success: false
    }
  }
}

/**
 * Check if a tool requires user permission based on workspace settings.
 */
export function toolRequiresPermission(toolName: string, permissions: WorkspacePermissions): boolean {
  // Read-only tools always allowed when read permission is granted
  const readTools = ['read_file', 'read_file_chunk', 'list_directory', 'search_files', 'file_info', 'inspect_path', 'directory_report', 'scan_file_windows', 'summarize_file', 'list_file_history', 'match_files', 'file_exists', 'read_memory', 'read_global_memory', 'search_chat_messages', 'search_chat_history']
  if (readTools.includes(toolName)) return !permissions.read

  // Write tools
  const writeTools = ['write_file', 'copy_file', 'duplicate_file', 'create_directory', 'save_memory', 'save_global_memory', 'log_attempt']
  if (writeTools.includes(toolName)) return !permissions.write

  // Edit tools
  const editTools = ['update_file', 'move_file', 'restore_file_history']
  if (editTools.includes(toolName)) return !permissions.edit

  // Delete tools
  if (toolName === 'delete_file') return !permissions.delete

  // Destructive tools always need permission
  const alwaysAsk = ['run_command', 'git_revert']
  if (alwaysAsk.includes(toolName)) return true

  // Git commit
  if (toolName === 'git_commit') return !permissions.write

  // Browser, web, plan, agent tools — no special permission needed
  return false
}

/**
 * Check if a tool is destructive (needs special warning).
 */
export function isDestructiveTool(toolName: string): boolean {
  return ['delete_file', 'run_command', 'git_revert'].includes(toolName)
}

/**
 * Format tool results as XML for LLM context injection.
 */
export function formatToolResults(results: ToolResult[]): string {
  return results
    .map((r) => {
      const statusAttr = r.success ? 'success' : 'error'
      return `<tool_result name="${r.name}" status="${statusAttr}">\n${r.result}\n</tool_result>`
    })
    .join('\n\n')
}
