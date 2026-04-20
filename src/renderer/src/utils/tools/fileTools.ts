/**
 * File tool executors — read, write, update, delete, list, search, copy, move, info, mkdir, match, duplicate
 */
import type { ToolCall, ToolResult } from '@/types'

export async function executeReadFile(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const result = await window.api.tools.readFile(workspacePath, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeWriteFile(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const content = call.arguments.content as string
  const result = await window.api.tools.writeFile(workspacePath, path, content)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeUpdateFile(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const oldContent = call.arguments.old_content as string
  const newContent = call.arguments.new_content as string
  const result = await window.api.tools.updateFile(workspacePath, path, oldContent, newContent)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeDeleteFile(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const result = await window.api.tools.deleteFile(workspacePath, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeListDirectory(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = (call.arguments.path as string) || '.'
  const result = await window.api.tools.listDirectory(workspacePath, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeSearchFiles(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const query = call.arguments.query as string
  const path = (call.arguments.path as string) || '.'
  const result = await window.api.tools.searchFiles(workspacePath, query, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeCopyFile(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const source = call.arguments.source as string
  const destination = call.arguments.destination as string
  const result = await window.api.tools.copyFile(workspacePath, source, destination)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeMoveFile(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const source = call.arguments.source as string
  const destination = call.arguments.destination as string
  const result = await window.api.tools.moveFile(workspacePath, source, destination)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeFileInfo(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const result = await window.api.tools.fileInfo(workspacePath, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeCreateDirectory(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const result = await window.api.tools.createDirectory(workspacePath, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeMatchFiles(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const pattern = call.arguments.pattern as string
  const path = (call.arguments.path as string) || '.'
  const result = await window.api.tools.matchFiles(workspacePath, pattern, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeDuplicateFile(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const result = await window.api.tools.duplicateFile(workspacePath, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeReadFileChunk(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const startLine = (call.arguments.start_line as number) || undefined
  const maxLines = (call.arguments.max_lines as number) || undefined
  const result = await window.api.tools.readFileChunk(workspacePath, path, startLine, maxLines)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeSummarizeFile(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const result = await window.api.tools.summarizeFile(workspacePath, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeListFileHistory(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const result = await window.api.tools.listFileHistory(workspacePath, path)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeRestoreFileHistory(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const path = call.arguments.path as string
  const snapshot = call.arguments.snapshot as string
  const result = await window.api.tools.restoreFileHistory(workspacePath, path, snapshot)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

/** Map tool names to their executors */
export const FILE_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  read_file: executeReadFile,
  read_file_chunk: executeReadFileChunk,
  write_file: executeWriteFile,
  update_file: executeUpdateFile,
  delete_file: executeDeleteFile,
  list_directory: executeListDirectory,
  search_files: executeSearchFiles,
  copy_file: executeCopyFile,
  move_file: executeMoveFile,
  file_info: executeFileInfo,
  summarize_file: executeSummarizeFile,
  list_file_history: executeListFileHistory,
  restore_file_history: executeRestoreFileHistory,
  create_directory: executeCreateDirectory,
  match_files: executeMatchFiles,
  duplicate_file: executeDuplicateFile
}
