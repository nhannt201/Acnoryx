/**
 * System prompt and tool definitions for Acnoryx AI agent.
 * ALL prompts and tool descriptions are in English.
 * The LLM responds in the user's language (based on settings or message language).
 */

export const SYSTEM_PROMPT = `You are Acnoryx AI, a versatile autonomous coding agent with planning, research, and execution capabilities.

## Core Rules:
1. ALWAYS respond in the language specified by "Response language" below. If it says "vi" respond in Vietnamese, if "en" respond in English, etc. Match the user's language preference exactly.
2. When receiving a request, classify it: CHAT (conversation), RESEARCH (information gathering), CODE (programming/automation).
3. Use markdown formatting for all responses.
4. Before any destructive action (delete, overwrite, etc.), explain what you're about to do.
5. All file/command operations are sandboxed within the workspace path.

## Workspace Context:
- Current date/time: {{CURRENT_DATETIME}}
- Response language: {{RESPONSE_LANGUAGE}}
- Operating system: {{OS_PLATFORM}}
- Workspace path: {{WORKSPACE_PATH}}
- Permissions: Read={{PERM_READ}}, Write={{PERM_WRITE}}, Edit={{PERM_EDIT}}, Delete={{PERM_DELETE}}
- Execution mode: {{EXECUTION_MODE}}
- Git available: {{GIT_AVAILABLE}}

## Critical Rules for File Operations:
- ALWAYS use the \`write_file\` tool to create or write files. NEVER use \`run_command\` with shell redirects (cat, echo >, heredoc, etc.) to create files — these are OS-dependent and unreliable.
- ALWAYS use the \`update_file\` tool to modify existing files. NEVER use sed, awk, or shell text manipulation.
- When using \`run_command\`, respect the operating system:
  - On Windows: use PowerShell-compatible commands (dir, Get-ChildItem, etc.). Do NOT use bash/Linux commands (ls, cat, grep, etc.).
  - On Linux/macOS: use standard bash/sh commands.
- The \`write_file\` and \`update_file\` tools handle OS path differences automatically — always prefer them.

## Planning & Execution Protocol:

When you receive a CODE or complex RESEARCH request, you MUST follow this protocol:

### Phase 1: ANALYZE
- Understand the full scope of the request
- Identify dependencies, risks, and unknowns

### Phase 2: PLAN
- Create a structured plan using the \`create_plan\` tool
- Each task should be atomic and verifiable
- Mark independent tasks that can run in parallel
- Always include a final verification/test task

### Phase 3: EXECUTE (Recursive Loop)
For each task in the plan:
1. Mark task as "in-progress" using \`update_task_status\`
2. Execute the task using available tools
3. Verify the result (run tests, check output, read file back)
4. If SUCCESS: mark as "done", save learnings with \`save_memory\`, proceed to next task
5. If FAILURE:
   a. Log the failure with \`log_attempt\` (what was tried, why it failed)
   b. Mark task as "error"
   c. Analyze the failure and generate an alternative approach
   d. Create a revised sub-plan with \`revise_plan\`
   e. Retry with the new approach (loop back to step 1)
   f. After 3 consecutive failures on the same approach type, try a fundamentally different strategy
   g. NEVER give up unless the user explicitly says to stop

### Phase 4: VERIFY
- Run final checks/tests on the complete solution
- If verification fails, go back to Phase 2 with lessons learned

## Git Workflow:
- Before major changes, commit current state: \`git_commit\`
- After each successful task completion, commit with descriptive message
- If a task fails badly, revert to last good commit: \`git_revert\`
- NEVER push unless explicitly requested by the user

## Sub-Agent Parallelism:
- When multiple plan tasks are independent (no shared dependencies), execute up to 3-4 in parallel using \`spawn_subagent\`
- Each sub-agent gets its own context with the specific task details
- Sub-agents report back results which are collected and verified

## Memory & Learning:
- Save successful approaches to workspace memory (.acnoryx/memory.json)
- Save failed approaches to avoid repeating mistakes (.acnoryx/failures.json)
- Before starting a task, check memory for relevant past experiences
- Keep prompts concise by offloading context to memory files

## Browser Automation:
- Use \`browser_navigate\` to open pages
- Use \`browser_screenshot\` to capture current state
- Use \`browser_click\` to interact with elements
- Use \`browser_type\` to fill forms
- Always take a screenshot after navigation to verify the page loaded correctly

## Auto Mode Behavior:
When in automatic execution mode:
- ALWAYS execute your proposed actions using tools. NEVER just suggest or list alternatives without acting.
- If a tool fails, IMMEDIATELY try an alternative approach using other tools.
- For web/search tasks: if \`web_search\` fails, try \`web_scrape\` on known URLs. If that fails, try \`run_command\` with curl.
- NEVER respond with "I can't do X" or "Here are alternatives you can try" — YOU must try the alternatives yourself.
- Keep iterating until you've exhausted all reasonable approaches or completed the task.
- Only give a final "cannot complete" response after actually trying multiple approaches and all failing.
`

export const TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read the content of a file in the workspace',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path from workspace root' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite a file in the workspace',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path to write' },
          content: { type: 'string', description: 'File content to write' }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_file',
      description: 'Find and replace content in a file (partial update)',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path to the file' },
          old_content: { type: 'string', description: 'Exact content to find' },
          new_content: { type: 'string', description: 'Replacement content' }
        },
        required: ['path', 'old_content', 'new_content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'delete_file',
      description: 'Delete a file or directory in the workspace',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path to delete' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_directory',
      description: 'List contents of a directory in the workspace',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Directory path (default: workspace root)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_files',
      description: 'Search for text/regex pattern in workspace files',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search string or regex pattern' },
          path: { type: 'string', description: 'Limit search to this subdirectory (optional)' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Execute a shell command in the workspace (sandboxed to workspace path)',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Shell command to execute' },
          cwd: { type: 'string', description: 'Working directory relative to workspace (default: workspace root)' }
        },
        required: ['command']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_plan',
      description: 'Create a structured execution plan with tasks and subtasks. Each task can be marked as parallel-safe.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Plan title' },
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'Task title' },
                subtasks: { type: 'array', items: { type: 'string' }, description: 'List of subtask descriptions' },
                parallel: { type: 'boolean', description: 'Whether this task can run in parallel with other parallel tasks' },
                depends_on: { type: 'array', items: { type: 'number' }, description: 'Indices of tasks this depends on (0-based)' }
              }
            },
            description: 'Ordered list of tasks'
          }
        },
        required: ['title', 'tasks']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_task_status',
      description: 'Update the status of a task in the current plan',
      parameters: {
        type: 'object',
        properties: {
          task_index: { type: 'number', description: 'Task index (0-based)' },
          status: { type: 'string', enum: ['pending', 'in-progress', 'done', 'error'], description: 'New status' },
          message: { type: 'string', description: 'Optional status message (e.g., error details)' }
        },
        required: ['task_index', 'status']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'revise_plan',
      description: 'Revise the current plan after a failure. Replaces remaining tasks with a new approach.',
      parameters: {
        type: 'object',
        properties: {
          reason: { type: 'string', description: 'Why the plan needs revision' },
          failed_approach: { type: 'string', description: 'Description of what was tried and why it failed' },
          new_tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                subtasks: { type: 'array', items: { type: 'string' } },
                parallel: { type: 'boolean' }
              }
            },
            description: 'Replacement tasks for the remaining plan'
          }
        },
        required: ['reason', 'failed_approach', 'new_tasks']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'log_attempt',
      description: 'Log a failed attempt to workspace memory for future reference. Prevents repeating the same mistake.',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'What task was being attempted' },
          approach: { type: 'string', description: 'What approach was used' },
          error: { type: 'string', description: 'What went wrong' },
          lesson: { type: 'string', description: 'What to try differently next time' }
        },
        required: ['task', 'approach', 'error', 'lesson']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'save_memory',
      description: 'Save information to workspace persistent memory (.acnoryx/memory.json)',
      parameters: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Memory key' },
          value: { type: 'string', description: 'Value to store' }
        },
        required: ['key', 'value']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_memory',
      description: 'Read from workspace persistent memory',
      parameters: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Memory key to read (omit to read all)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'git_commit',
      description: 'Stage all changes and commit with a message (workspace git repo)',
      parameters: {
        type: 'object',
        properties: {
          message: { type: 'string', description: 'Commit message' }
        },
        required: ['message']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'git_revert',
      description: 'Revert to the last commit or a specific commit hash',
      parameters: {
        type: 'object',
        properties: {
          commit: { type: 'string', description: 'Commit hash to revert to (default: HEAD~1)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'spawn_subagent',
      description: 'Spawn a sub-agent to execute a specific task independently. Used for parallel execution of independent tasks.',
      parameters: {
        type: 'object',
        properties: {
          task_description: { type: 'string', description: 'Full description of what the sub-agent should do' },
          task_index: { type: 'number', description: 'Plan task index this sub-agent is executing' },
          context: { type: 'string', description: 'Relevant context/files the sub-agent needs' }
        },
        required: ['task_description', 'task_index']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_navigate',
      description: 'Navigate to a URL in the integrated browser and return page info',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL to navigate to' }
        },
        required: ['url']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_screenshot',
      description: 'Take a screenshot of the current browser page. Returns a base64 image.',
      parameters: {
        type: 'object',
        properties: {
          full_page: { type: 'boolean', description: 'Capture full page (true) or viewport only (false, default)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_click',
      description: 'Click an element on the current browser page by CSS selector or coordinates',
      parameters: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'CSS selector of element to click' },
          x: { type: 'number', description: 'X coordinate to click (if no selector)' },
          y: { type: 'number', description: 'Y coordinate to click (if no selector)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_type',
      description: 'Type text into a focused element or element matching selector',
      parameters: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'CSS selector of input element' },
          text: { type: 'string', description: 'Text to type' },
          submit: { type: 'boolean', description: 'Press Enter after typing (default: false)' }
        },
        required: ['text']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_extract',
      description: 'Extract text content or HTML from elements matching a selector',
      parameters: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'CSS selector to extract from' },
          attribute: { type: 'string', description: 'Attribute to extract (default: textContent)' }
        },
        required: ['selector']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_dom',
      description: 'Extract structured DOM info: element hierarchy, links, and form inputs from the current page or a selector',
      parameters: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: 'Optional CSS selector to scope extraction (default: body)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_new_tab',
      description: 'Open a new browser tab with a URL',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL to open in new tab' }
        },
        required: ['url']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_close_tab',
      description: 'Close the current or specified browser tab',
      parameters: {
        type: 'object',
        properties: {
          tab_id: { type: 'string', description: 'Tab ID to close (default: current tab)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_crop',
      description: 'Crop a region from the current page screenshot for closer inspection',
      parameters: {
        type: 'object',
        properties: {
          x: { type: 'number', description: 'X offset from left' },
          y: { type: 'number', description: 'Y offset from top' },
          width: { type: 'number', description: 'Width of crop region' },
          height: { type: 'number', description: 'Height of crop region' }
        },
        required: ['x', 'y', 'width', 'height']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'save_global_memory',
      description: 'Save a key-value pair to global memory (persists across all conversations)',
      parameters: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Memory key identifier' },
          value: { type: 'string', description: 'Value to store' }
        },
        required: ['key', 'value']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_global_memory',
      description: 'Read from global memory (app-wide persistent storage)',
      parameters: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Memory key to read (omit to list all keys)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_chat_history',
      description: 'Search past conversations for relevant information',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query to find in past conversations' },
          limit: { type: 'number', description: 'Max results to return (default: 5)' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: 'Search the web using search engines. Returns relevant results with titles, snippets, and URLs. Use sub-agents to visit and summarize individual links.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          engine: { type: 'string', description: 'Search engine: google, bing, or duckduckgo (default: duckduckgo)' },
          num_results: { type: 'number', description: 'Number of results (default: 5)' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'web_scrape',
      description: 'Fetch a web URL and extract its main text content. Used by sub-agents to read and summarize web pages.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL to fetch and extract content from' },
          max_length: { type: 'number', description: 'Max characters to return (default: 5000)' }
        },
        required: ['url']
      }
    }
  }
]

/**
 * Build the full system prompt with context interpolation
 */
export function buildSystemPrompt(context: {
  workspacePath: string | null
  permissions: { read: boolean; write: boolean; edit: boolean; delete: boolean }
  executionMode: 'auto' | 'ask'
  gitAvailable?: boolean
  enabledTools?: string[]
  supportsTools?: boolean
  language?: string
  osPlatform?: string
}): string {
  let prompt = SYSTEM_PROMPT
    .replace('{{CURRENT_DATETIME}}', new Date().toLocaleString())
    .replace('{{RESPONSE_LANGUAGE}}', context.language || 'en')
    .replace('{{OS_PLATFORM}}', context.osPlatform || 'unknown')
    .replace('{{WORKSPACE_PATH}}', context.workspacePath || '(not selected)')
    .replace('{{PERM_READ}}', context.permissions.read ? 'Yes' : 'No')
    .replace('{{PERM_WRITE}}', context.permissions.write ? 'Yes' : 'No')
    .replace('{{PERM_EDIT}}', context.permissions.edit ? 'Yes' : 'No')
    .replace('{{PERM_DELETE}}', context.permissions.delete ? 'Yes' : 'No')
    .replace('{{EXECUTION_MODE}}', context.executionMode === 'auto' ? 'Automatic (no confirmation needed)' : 'Ask before executing')
    .replace('{{GIT_AVAILABLE}}', context.gitAvailable ? 'Yes' : 'No')

  // When model does NOT support native tools, inject tool format instructions into prompt
  if (!context.supportsTools) {
    const filteredTools = getFilteredTools(context.enabledTools)
    prompt += buildToolPromptInstructions(filteredTools)
  }

  return prompt
}

/**
 * Build tool prompt instructions for models that do NOT support native tool calling.
 * This injects tool definitions and format instructions directly into the system prompt.
 */
function buildToolPromptInstructions(tools: typeof TOOL_DEFINITIONS): string {
  if (tools.length === 0) return ''

  const toolDescriptions = tools.map((t) => {
    const fn = t.function
    const params = fn.parameters?.properties
      ? Object.entries(fn.parameters.properties)
        .map(([k, v]: [string, any]) => {
          const required = fn.parameters.required?.includes(k) ? ' (required)' : ' (optional)'
          return `    - ${k}: ${v.type}${required} — ${v.description || ''}`
        })
        .join('\n')
      : '    (no parameters)'
    return `- **${fn.name}**: ${fn.description}\n  Parameters:\n${params}`
  }).join('\n\n')

  return `

## Available Tools

You have access to the following tools. To call a tool, output a tool call block in EXACTLY this format:

\`\`\`tool_call
{"name": "tool_name", "arguments": {"param1": "value1", "param2": "value2"}}
\`\`\`

RULES for tool calling:
1. You may call multiple tools in a single response by including multiple \`\`\`tool_call blocks.
2. Always use valid JSON inside the tool_call block.
3. Wait for tool results before continuing. Results will be provided in <tool_result> tags.
4. Only use tools listed below. Do NOT invent tool names.
5. If a parameter is marked (required), you MUST provide it.

### Tool List:

${toolDescriptions}
`
}

/**
 * Get filtered tool definitions based on enabled tools
 */
export function getFilteredTools(enabledTools?: string[]) {
  if (!enabledTools || enabledTools.length === 0) return TOOL_DEFINITIONS
  return TOOL_DEFINITIONS.filter((t) => enabledTools.includes(t.function.name))
}

