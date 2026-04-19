/**
 * Tool execution engine for Acnoryx AI agent.
 * Executes tool calls received from LLM responses via Electron IPC.
 */
import type { ToolCall, ToolResult } from '@/types'

/**
 * Parse tool calls from LLM text response.
 * Supports format: ```tool_call\n{"name": "...", "arguments": {...}}\n```
 * Also supports: <tool_call>{"name": "...", "arguments": {...}}</tool_call>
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
        calls.push({
          id: crypto.randomUUID(),
          name: parsed.name,
          arguments: parsed.arguments || {}
        })
      }
    } catch { /* skip malformed */ }
  }

  // Pattern 2: <tool_call>{...}</tool_call>
  const tagRegex = /<tool_call>([\s\S]*?)<\/tool_call>/g
  while ((match = tagRegex.exec(content)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim())
      if (parsed.name) {
        calls.push({
          id: crypto.randomUUID(),
          name: parsed.name,
          arguments: parsed.arguments || {}
        })
      }
    } catch { /* skip malformed */ }
  }

  // Pattern 3: Ollama native tool_calls in JSON (from structured output)
  // {"tool_calls": [{"function": {"name": "...", "arguments": {...}}}]}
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
 * Execute a single tool call via Electron IPC.
 * Returns the result string.
 */
export async function executeTool(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const { name, arguments: args } = call

  try {
    let result: string

    switch (name) {
      case 'read_file': {
        const path = args.path as string
        result = await window.api.tools.readFile(workspacePath, path)
        break
      }
      case 'write_file': {
        const path = args.path as string
        const content = args.content as string
        result = await window.api.tools.writeFile(workspacePath, path, content)
        break
      }
      case 'update_file': {
        const path = args.path as string
        const oldContent = args.old_content as string
        const newContent = args.new_content as string
        result = await window.api.tools.updateFile(workspacePath, path, oldContent, newContent)
        break
      }
      case 'delete_file': {
        const path = args.path as string
        result = await window.api.tools.deleteFile(workspacePath, path)
        break
      }
      case 'list_directory': {
        const path = (args.path as string) || '.'
        result = await window.api.tools.listDirectory(workspacePath, path)
        break
      }
      case 'search_files': {
        const query = args.query as string
        const path = (args.path as string) || '.'
        result = await window.api.tools.searchFiles(workspacePath, query, path)
        break
      }
      case 'run_command': {
        const command = args.command as string
        const cwd = (args.cwd as string) || undefined
        result = await window.api.tools.runCommand(workspacePath, command, cwd)
        if (result.startsWith('Command failed:')) {
          return { toolCallId: call.id, name, result, success: false }
        }
        break
      }
      case 'create_plan': {
        const title = args.title as string
        const tasks = args.tasks as Array<{ title: string; subtasks?: string[]; parallel?: boolean; depends_on?: number[] }>
        result = `Plan created: "${title}" with ${tasks.length} tasks`
        window.dispatchEvent(new CustomEvent('acnoryx:create-plan', { detail: { title, tasks } }))
        break
      }
      case 'update_task_status': {
        const taskIndex = args.task_index as number
        const status = args.status as string
        const message = (args.message as string) || undefined
        result = `Task ${taskIndex} status → ${status}${message ? ': ' + message : ''}`
        window.dispatchEvent(new CustomEvent('acnoryx:update-task', { detail: { taskIndex, status, message } }))
        break
      }
      case 'revise_plan': {
        const reason = args.reason as string
        const failedApproach = args.failed_approach as string
        const newTasks = args.new_tasks as Array<{ title: string; subtasks?: string[]; parallel?: boolean }>
        result = `Plan revised: ${reason}. New tasks: ${newTasks.length}`
        window.dispatchEvent(new CustomEvent('acnoryx:revise-plan', { detail: { reason, failedApproach, newTasks } }))
        break
      }
      case 'log_attempt': {
        const task = args.task as string
        const approach = args.approach as string
        const error = args.error as string
        const lesson = args.lesson as string
        result = await window.api.tools.logAttempt(workspacePath, task, approach, error, lesson)
        break
      }
      case 'save_memory': {
        const key = args.key as string
        const value = args.value as string
        result = await window.api.tools.saveMemory(workspacePath, key, value)
        break
      }
      case 'read_memory': {
        const key = (args.key as string) || undefined
        result = await window.api.tools.readMemory(workspacePath, key)
        break
      }
      case 'git_commit': {
        const message = args.message as string
        result = await window.api.tools.gitCommit(workspacePath, message)
        break
      }
      case 'git_revert': {
        const commit = (args.commit as string) || undefined
        result = await window.api.tools.gitRevert(workspacePath, commit)
        break
      }
      case 'spawn_subagent': {
        const taskDesc = args.task_description as string
        const taskIndex = args.task_index as number
        const context = (args.context as string) || ''
        result = `Sub-agent spawned for task ${taskIndex}: "${taskDesc.slice(0, 80)}..."`
        window.dispatchEvent(new CustomEvent('acnoryx:spawn-subagent', { detail: { taskDesc, taskIndex, context } }))
        break
      }
      case 'browser_navigate': {
        const url = args.url as string
        result = await window.api.tools.browserNavigate(url)
        break
      }
      case 'browser_screenshot': {
        const fullPage = (args.full_page as boolean) || false
        result = await window.api.tools.browserScreenshot(fullPage)
        break
      }
      case 'browser_click': {
        const selector = (args.selector as string) || undefined
        const x = (args.x as number) || undefined
        const y = (args.y as number) || undefined
        result = await window.api.tools.browserClick(selector, x, y)
        break
      }
      case 'browser_type': {
        const selector = (args.selector as string) || undefined
        const text = args.text as string
        const submit = (args.submit as boolean) || false
        result = await window.api.tools.browserType(selector, text, submit)
        break
      }
      case 'browser_extract': {
        const selector = args.selector as string
        const attribute = (args.attribute as string) || undefined
        result = await window.api.tools.browserExtract(selector, attribute)
        break
      }
      case 'browser_dom': {
        const selector = (args.selector as string) || undefined
        result = await window.api.tools.browserDom(selector)
        break
      }
      case 'browser_new_tab': {
        const url = args.url as string
        result = await window.api.tools.browserNewTab(url)
        break
      }
      case 'browser_close_tab': {
        const tabId = (args.tab_id as string) || undefined
        result = await window.api.tools.browserCloseTab(tabId)
        break
      }
      case 'browser_crop': {
        const x = args.x as number
        const y = args.y as number
        const width = args.width as number
        const height = args.height as number
        result = await window.api.tools.browserCrop(x, y, width, height)
        break
      }
      case 'save_global_memory': {
        const key = args.key as string
        const value = args.value as string
        window.dispatchEvent(new CustomEvent('acnoryx:save-global-memory', { detail: { key, value } }))
        result = `Saved to global memory: ${key}`
        break
      }
      case 'read_global_memory': {
        const key = (args.key as string) || undefined
        window.dispatchEvent(new CustomEvent('acnoryx:read-global-memory', { detail: { key } }))
        // Synchronous read from localStorage
        const memData = localStorage.getItem('acnoryx-global-memory')
        const entries = memData ? JSON.parse(memData) : []
        if (key) {
          const found = entries.find((e: { key: string }) => e.key === key)
          result = found ? found.value : `(no global memory entry for key: ${key})`
        } else {
          result = entries.length > 0
            ? entries.map((e: { key: string; value: string }) => `${e.key}: ${e.value.slice(0, 100)}`).join('\n')
            : '(no global memory entries)'
        }
        break
      }
      case 'search_chat_history': {
        const query = (args.query as string).toLowerCase()
        const limit = (args.limit as number) || 5
        const convData = localStorage.getItem('acnoryx-conversations')
        const convs = convData ? JSON.parse(convData) : []
        const results: string[] = []
        for (const conv of convs) {
          if (results.length >= limit) break
          for (const msg of (conv.messages || [])) {
            if (results.length >= limit) break
            if (msg.content && msg.content.toLowerCase().includes(query)) {
              results.push(`[${conv.title}] (${msg.role}): ${msg.content.slice(0, 200)}`)
            }
          }
        }
        result = results.length > 0 ? results.join('\n---\n') : `No results found for: "${query}"`
        break
      }
      case 'web_search': {
        const query = args.query as string
        const engine = (args.engine as string) || 'duckduckgo'
        const numResults = (args.num_results as number) || 5
        result = await window.api.tools.webSearch(query, engine, numResults)
        if (result.startsWith('Search error:') || result.startsWith('Error:')) {
          return { toolCallId: call.id, name, result, success: false }
        }
        break
      }
      case 'web_scrape': {
        const url = args.url as string
        const maxLength = (args.max_length as number) || 5000
        result = await window.api.tools.webScrape(url, maxLength)
        if (result.startsWith('Scrape error:') || result.startsWith('Error:')) {
          return { toolCallId: call.id, name, result, success: false }
        }
        break
      }
      default:
        result = `Unknown tool: ${name}`
        return { toolCallId: call.id, name, result, success: false }
    }

    return { toolCallId: call.id, name, result, success: true }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err)
    return { toolCallId: call.id, name, result: `Error: ${errMsg}`, success: false }
  }
}

/**
 * Check if a tool requires permission based on workspace permissions.
 */
export function toolRequiresPermission(
  toolName: string,
  permissions: { read: boolean; write: boolean; edit: boolean; delete: boolean }
): boolean {
  switch (toolName) {
    case 'read_file':
    case 'list_directory':
    case 'search_files':
    case 'read_memory':
    case 'browser_navigate':
    case 'browser_screenshot':
    case 'browser_extract':
    case 'browser_dom':
    case 'browser_crop':
    case 'web_search':
    case 'web_scrape':
    case 'read_global_memory':
    case 'search_chat_history':
      return !permissions.read
    case 'write_file':
    case 'save_memory':
    case 'log_attempt':
    case 'git_commit':
      return !permissions.write
    case 'update_file':
    case 'revise_plan':
      return !permissions.edit
    case 'delete_file':
    case 'git_revert':
      return !permissions.delete
    case 'run_command':
    case 'browser_click':
    case 'browser_type':
    case 'browser_new_tab':
    case 'browser_close_tab':
    case 'save_global_memory':
      return !permissions.write
    default:
      return false
  }
}

/**
 * Determine if a tool is "dangerous" (destructive action).
 */
export function isDestructiveTool(toolName: string): boolean {
  return ['delete_file', 'run_command', 'git_revert'].includes(toolName)
}

/**
 * Format tool results for injection back into LLM conversation.
 */
export function formatToolResults(results: ToolResult[]): string {
  return results
    .map((r) => `<tool_result name="${r.name}" success="${r.success}">\n${r.result}\n</tool_result>`)
    .join('\n\n')
}
