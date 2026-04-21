type ToolProperty = {
  type?: string
  description?: string
  enum?: string[]
  items?: Record<string, unknown>
  properties?: Record<string, unknown>
}

export interface ToolDefinition {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: {
      type: 'object'
      properties: Record<string, ToolProperty>
      required: string[]
    }
  }
}

const stringProp = (description: string, extra: Partial<ToolProperty> = {}): ToolProperty => ({ type: 'string', description, ...extra })
const numberProp = (description: string, extra: Partial<ToolProperty> = {}): ToolProperty => ({ type: 'number', description, ...extra })
const booleanProp = (description: string, extra: Partial<ToolProperty> = {}): ToolProperty => ({ type: 'boolean', description, ...extra })
const arrayProp = (description: string, items: Record<string, unknown> = { type: 'string' }): ToolProperty => ({ type: 'array', description, items })

function defineTool(
  name: string,
  description: string,
  properties: Record<string, ToolProperty> = {},
  required: string[] = []
): ToolDefinition {
  return {
    type: 'function',
    function: {
      name,
      description,
      parameters: {
        type: 'object',
        properties,
        required
      }
    }
  }
}

const FILE_TOOLS: ToolDefinition[] = [
  defineTool('read_file', 'Read a workspace file. Prefer inspect_path first for large files.', { path: stringProp('Relative workspace path') }, ['path']),
  defineTool('read_file_chunk', 'Read a bounded line window from a text file.', {
    path: stringProp('Relative workspace path'),
    start_line: numberProp('1-based start line'),
    max_lines: numberProp('Lines to return, usually 10-50')
  }, ['path']),
  defineTool('write_file', 'Create or overwrite a workspace file.', {
    path: stringProp('Relative workspace path'),
    content: stringProp('Full file content')
  }, ['path', 'content']),
  defineTool('update_file', 'Replace an exact file fragment with new content.', {
    path: stringProp('Relative workspace path'),
    old_content: stringProp('Exact content to replace'),
    new_content: stringProp('Replacement content')
  }, ['path', 'old_content', 'new_content']),
  defineTool('delete_file', 'Delete a file or directory.', { path: stringProp('Relative workspace path') }, ['path']),
  defineTool('list_directory', 'List a directory.', { path: stringProp('Directory path, default workspace root') }),
  defineTool('search_files', 'Search workspace files for text or regex.', {
    query: stringProp('Search text or regex'),
    path: stringProp('Optional subdirectory scope')
  }, ['query']),
  defineTool('copy_file', 'Copy a file or directory.', {
    source: stringProp('Source path'),
    destination: stringProp('Destination path')
  }, ['source', 'destination']),
  defineTool('move_file', 'Move or rename a file or directory.', {
    source: stringProp('Source path'),
    destination: stringProp('Destination path')
  }, ['source', 'destination']),
  defineTool('file_info', 'Get metadata for a file or directory.', { path: stringProp('Target path') }, ['path']),
  defineTool('inspect_path', 'Inspect a file or directory before reading it.', { path: stringProp('Target path') }, ['path']),
  defineTool('directory_report', 'Build a markdown tree with file stats for a directory.', {
    path: stringProp('Directory path, default workspace root'),
    max_depth: numberProp('Scan depth limit'),
    max_entries: numberProp('Entry limit')
  }),
  defineTool('scan_file_windows', 'Scan a large text file in 10-50 line windows for a task target.', {
    path: stringProp('Text file path'),
    target: stringProp('Bug, task, or search target'),
    start_line: numberProp('1-based start line'),
    window_size: numberProp('Lines per window, 10-50'),
    max_windows: numberProp('How many windows to scan this call')
  }, ['path']),
  defineTool('summarize_file', 'Get a short structural preview of a file.', { path: stringProp('File path') }, ['path']),
  defineTool('list_file_history', 'List safe snapshots for a file.', { path: stringProp('Tracked file path') }, ['path']),
  defineTool('restore_file_history', 'Restore a file from a safe snapshot.', {
    path: stringProp('Tracked file path'),
    snapshot: stringProp('Snapshot name')
  }, ['path', 'snapshot']),
  defineTool('create_directory', 'Create a directory, including parents.', { path: stringProp('Directory path') }, ['path']),
  defineTool('match_files', 'Find files by glob-like pattern.', {
    pattern: stringProp('Glob-like pattern'),
    path: stringProp('Optional base directory')
  }, ['pattern']),
  defineTool('duplicate_file', 'Duplicate a file with a copy suffix.', { path: stringProp('File path') }, ['path']),
  defineTool('file_exists', 'Check whether a file or directory exists.', { path: stringProp('Path to check') }, ['path'])
]

const TERMINAL_TOOLS: ToolDefinition[] = [
  defineTool('run_command', 'Run a shell command inside the workspace.', {
    command: stringProp('Shell command'),
    cwd: stringProp('Optional relative working directory')
  }, ['command'])
]

const PLAN_TOOLS: ToolDefinition[] = [
  defineTool('create_plan', 'Create a user-facing execution plan.', {
    title: stringProp('Plan title'),
    tasks: arrayProp('Ordered task objects with title, optional children, optional parallel flag', { type: 'object' })
  }, ['title', 'tasks']),
  defineTool('update_plan', 'Update the active plan title, tasks, or completion state.', {
    title: stringProp('Optional new title'),
    reason: stringProp('Why the plan changed'),
    tasks: arrayProp('Replacement task objects', { type: 'object' }),
    completed: booleanProp('Whether the plan is complete')
  }, ['reason']),
  defineTool('add_plan_item', 'Add a plan item.', {
    title: stringProp('Item title'),
    parent_id: stringProp('Optional parent item id'),
    position: numberProp('Optional insert position')
  }, ['title']),
  defineTool('update_plan_item', 'Update a plan item.', {
    item_id: stringProp('Plan item id'),
    status: stringProp('New status', { enum: ['pending', 'in-progress', 'done', 'error', 'skipped'] }),
    title: stringProp('Optional new title'),
    message: stringProp('Optional status note')
  }, ['item_id', 'status']),
  defineTool('remove_plan_item', 'Remove a plan item and its children.', { item_id: stringProp('Plan item id') }, ['item_id'])
]

const MEMORY_TOOLS: ToolDefinition[] = [
  defineTool('save_memory', 'Save workspace memory.', {
    key: stringProp('Memory key'),
    value: stringProp('Memory value')
  }, ['key', 'value']),
  defineTool('read_memory', 'Read workspace memory.', { key: stringProp('Optional memory key') }),
  defineTool('log_attempt', 'Log a failed approach for later reuse.', {
    task: stringProp('Task attempted'),
    approach: stringProp('Approach used'),
    error: stringProp('Failure summary'),
    lesson: stringProp('What to do differently next time')
  }, ['task', 'approach', 'error', 'lesson'])
]

const GIT_TOOLS: ToolDefinition[] = [
  defineTool('git_commit', 'Stage all changes and create a commit.', { message: stringProp('Commit message') }, ['message']),
  defineTool('git_revert', 'Revert to an earlier commit.', { commit: stringProp('Commit hash, default HEAD~1') })
]

const AGENT_TOOLS: ToolDefinition[] = [
  defineTool('agent_plan', 'Plan Agent: create or revise a user-facing plan.', {
    request: stringProp('Planning request'),
    context: stringProp('Optional planning context')
  }, ['request']),
  defineTool('agent_memory', 'Memory Agent: maintain durable workspace notes.', {
    action: stringProp('read, save, update, or organize memory'),
    key: stringProp('Optional topic or key'),
    content: stringProp('Optional content to save')
  }, ['action']),
  defineTool('agent_search_messages', 'Message Search Agent: search the current conversation.', { query: stringProp('Search query') }, ['query']),
  defineTool('agent_compact', 'Compact Agent: compress conversation state when context is high.', { reason: stringProp('Why compaction is needed') }),
  defineTool('agent_history', 'History Agent: search older conversations.', {
    query: stringProp('Search query'),
    limit: numberProp('Maximum results')
  }, ['query']),
  defineTool('agent_summary', 'Summary Agent: distill a web page, document, DOM, or extracted text.', {
    url: stringProp('Optional source URL'),
    content: stringProp('Optional raw content'),
    focus: stringProp('Optional summary focus')
  }),
  defineTool('agent_browser', 'Browser Agent: browse rendered pages and gather sources.', {
    task: stringProp('Browser task'),
    url: stringProp('Optional starting URL')
  }, ['task']),
  defineTool('agent_exec', 'Exec Agent: run command-driven workflows.', {
    task: stringProp('Execution task'),
    context: stringProp('Optional execution context')
  }, ['task']),
  defineTool('agent_file', 'File Agent: inspect files or folders in small bounded windows.', {
    path: stringProp('Primary file or folder path'),
    task: stringProp('Inspection task'),
    target: stringProp('Specific bug or question'),
    context: stringProp('Optional extra context')
  }, ['path', 'task']),
  defineTool('agent_workspace', 'Workspace Agent: read and edit files in the workspace.', { task: stringProp('Workspace task') }, ['task']),
  defineTool('agent_folder', 'Folder Agent: directory-focused workspace operations.', {
    request: stringProp('Folder task'),
    context: stringProp('Optional folder context')
  }, ['request'])
]

const BROWSER_TOOLS: ToolDefinition[] = [
  defineTool('browser_navigate', 'Navigate a browser tab to a URL.', {
    url: stringProp('URL to visit'),
    tab_id: stringProp('Optional tab id to reuse')
  }, ['url']),
  defineTool('browser_screenshot', 'Capture a browser screenshot.', {
    full_page: booleanProp('Capture the full page'),
    tab_id: stringProp('Optional tab id')
  }),
  defineTool('browser_click', 'Click inside a browser page.', {
    selector: stringProp('Optional CSS selector'),
    x: numberProp('Optional x coordinate'),
    y: numberProp('Optional y coordinate'),
    tab_id: stringProp('Optional tab id')
  }),
  defineTool('browser_type', 'Type text into a browser page.', {
    selector: stringProp('Optional CSS selector'),
    text: stringProp('Text to type'),
    submit: booleanProp('Submit after typing'),
    tab_id: stringProp('Optional tab id')
  }, ['text']),
  defineTool('browser_extract', 'Extract rendered content from a page.', {
    selector: stringProp('CSS selector'),
    attribute: stringProp('Optional attribute name'),
    tab_id: stringProp('Optional tab id')
  }, ['selector']),
  defineTool('browser_dom', 'Read rendered DOM from the current page.', {
    selector: stringProp('Optional CSS selector'),
    tab_id: stringProp('Optional tab id')
  }),
  defineTool('browser_activate_tab', 'Switch the active browser tab.', { tab_id: stringProp('Tab id') }, ['tab_id']),
  defineTool('browser_new_tab', 'Open a new browser tab.', { url: stringProp('URL to open') }, ['url']),
  defineTool('browser_close_tab', 'Close a browser tab.', { tab_id: stringProp('Optional tab id') }),
  defineTool('browser_crop', 'Crop a screenshot region.', {
    x: numberProp('Left coordinate'),
    y: numberProp('Top coordinate'),
    width: numberProp('Crop width'),
    height: numberProp('Crop height'),
    tab_id: stringProp('Optional tab id')
  }, ['x', 'y', 'width', 'height'])
]

const WEB_TOOLS: ToolDefinition[] = [
  defineTool('web_search', 'Search the web without loading the full browser UI.', {
    query: stringProp('Search query'),
    engine: stringProp('google, bing, or duckduckgo'),
    num_results: numberProp('Maximum results')
  }, ['query']),
  defineTool('web_scrape', 'Legacy fallback: fetch raw page text without JS rendering.', {
    url: stringProp('URL to fetch'),
    max_length: numberProp('Maximum response length')
  }, ['url'])
]

const CROSS_CONVERSATION_TOOLS: ToolDefinition[] = [
  defineTool('save_global_memory', 'Save memory shared across conversations.', {
    key: stringProp('Memory key'),
    value: stringProp('Memory value')
  }, ['key', 'value']),
  defineTool('read_global_memory', 'Read shared global memory.', { key: stringProp('Optional memory key') }),
  defineTool('search_chat_messages', 'Search the current conversation.', {
    query: stringProp('Search query'),
    limit: numberProp('Maximum results')
  }, ['query']),
  defineTool('search_chat_history', 'Search older conversations.', {
    query: stringProp('Search query'),
    limit: numberProp('Maximum results')
  }, ['query'])
]

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  ...FILE_TOOLS,
  ...TERMINAL_TOOLS,
  ...PLAN_TOOLS,
  ...MEMORY_TOOLS,
  ...GIT_TOOLS,
  ...AGENT_TOOLS,
  ...BROWSER_TOOLS,
  ...WEB_TOOLS,
  ...CROSS_CONVERSATION_TOOLS
]

function describeProperty(name: string, property: ToolProperty, required: boolean): string {
  const itemType = property.items && typeof property.items === 'object' && 'type' in property.items
    ? String((property.items as { type?: string }).type || 'any')
    : null
  const enumSuffix = property.enum?.length ? `:${property.enum.join('|')}` : ''
  const baseType = property.type === 'array' && itemType ? `array<${itemType}>` : property.type || 'any'
  return `${name}${required ? '*' : ''}:${baseType}${enumSuffix}`
}

export function buildToolPromptInstructions(tools: ToolDefinition[]): string {
  if (tools.length === 0) return ''

  const toolDescriptions = tools
    .map((tool) => {
      const params = Object.entries(tool.function.parameters.properties)
        .map(([name, property]) => describeProperty(name, property, tool.function.parameters.required.includes(name)))
        .join(', ')
      return `- ${tool.function.name}(${params || 'no args'}): ${tool.function.description}`
    })
    .join('\n')

  return [
    '',
    '## Tool Calls',
    'Emit one or more blocks exactly like this:',
    '```tool_call',
    '{"name":"tool_name","arguments":{"key":"value"}}',
    '```',
    'Rules: use valid JSON, one block per call, and only the tools below.',
    '',
    toolDescriptions
  ].join('\n')
}

export function getFilteredTools(enabledTools?: string[]): ToolDefinition[] {
  if (!enabledTools || enabledTools.length === 0) return TOOL_DEFINITIONS
  return TOOL_DEFINITIONS.filter((tool) => enabledTools.includes(tool.function.name))
}