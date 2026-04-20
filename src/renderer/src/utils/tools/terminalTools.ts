/**
 * Terminal tool executor — run_command
 */
import type { ToolCall, ToolResult } from '@/types'

export async function executeRunCommand(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const command = call.arguments.command as string
  const cwd = (call.arguments.cwd as string) || undefined
  const result = await window.api.tools.runCommand(workspacePath, command, cwd)
  if (result.startsWith('Command failed:')) {
    return { toolCallId: call.id, name: call.name, result, success: false }
  }
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export const TERMINAL_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  run_command: executeRunCommand
}
