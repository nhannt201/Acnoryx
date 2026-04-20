/**
 * Git tool executors — git_commit, git_revert
 */
import type { ToolCall, ToolResult } from '@/types'

export async function executeGitCommit(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const message = call.arguments.message as string
  const result = await window.api.tools.gitCommit(workspacePath, message)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeGitRevert(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const commit = (call.arguments.commit as string) || undefined
  const result = await window.api.tools.gitRevert(workspacePath, commit)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export const GIT_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  git_commit: executeGitCommit,
  git_revert: executeGitRevert
}
