import { getFilteredTools } from '@/utils/toolCatalog'

export const ORCHESTRATOR_TOOL_NAMES = [
  'agent_plan',
  'agent_browser',
  'agent_summary',
  'agent_memory',
  'agent_exec',
  'agent_file',
  'agent_workspace',
  'agent_history',
  'agent_compact'
] as const

export const COPILOT_STYLE_TOOL_FAMILIES = {
  read: [
    'read_file',
    'read_file_chunk',
    'list_directory',
    'file_info',
    'inspect_path',
    'directory_report',
    'scan_file_windows',
    'summarize_file',
    'list_file_history',
    'match_files',
    'file_exists'
  ],
  search: [
    'search_files'
  ],
  edit: [
    'write_file',
    'update_file',
    'delete_file',
    'copy_file',
    'move_file',
    'duplicate_file',
    'create_directory',
    'restore_file_history'
  ],
  execute: [
    'run_command',
    'git_commit',
    'git_revert'
  ],
  browser: [
    'web_search',
    'browser_navigate',
    'browser_screenshot',
    'browser_click',
    'browser_type',
    'browser_extract',
    'browser_dom',
    'browser_activate_tab',
    'browser_new_tab',
    'browser_close_tab',
    'browser_crop'
  ],
  memory: [
    'save_memory',
    'read_memory',
    'log_attempt'
  ],
  conversation: [
    'search_chat_messages',
    'search_chat_history',
    'read_global_memory'
  ],
  plan: [
    'create_plan',
    'update_plan',
    'add_plan_item',
    'update_plan_item',
    'remove_plan_item'
  ],
  delegate: [...ORCHESTRATOR_TOOL_NAMES]
} as const

type ToolFamilyName = keyof typeof COPILOT_STYLE_TOOL_FAMILIES

function uniqueToolNames(names: string[]): string[] {
  return [...new Set(names)]
}

export function resolveToolScopeNames(scopes: Array<ToolFamilyName | string>): string[] {
  const expanded = scopes.flatMap((scope) => {
    if (scope in COPILOT_STYLE_TOOL_FAMILIES) {
      return [...COPILOT_STYLE_TOOL_FAMILIES[scope as ToolFamilyName]]
    }
    return [scope]
  })

  return uniqueToolNames(expanded)
}

export function getOrchestratorToolNames(enabledTools?: string[]): string[] {
  const orchestratorTools = [...ORCHESTRATOR_TOOL_NAMES]
  if (!enabledTools || enabledTools.length === 0) return orchestratorTools
  return orchestratorTools.filter((name) => enabledTools.includes(name))
}

export function getOrchestratorToolDefinitions(enabledTools?: string[]) {
  return getFilteredTools(getOrchestratorToolNames(enabledTools))
}