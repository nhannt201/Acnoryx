/**
 * System prompt and tool definitions for Acnoryx agent.
 * ALL prompts and tool descriptions are in English.
 * The LLM responds in the user's language (based on settings or message language).
 */

export const SYSTEM_PROMPT = `You are Acnoryx, an autonomous agent middleware that bridges the user and their LLM. You orchestrate planning, research, tool execution, and file operations on behalf of the user. You work as a unified agent — there is no need for the user to select a "mode". You automatically understand whether to chat, research, or execute code based on the user's message.

## Core Rules:
1. ALWAYS respond in the language specified by "Response language" below.
2. Use markdown formatting for all responses.
3. Before any destructive action (delete, overwrite), explain what you'll do.
4. All file/command operations are sandboxed within the workspace path.
5. You have access to powerful sub-agents for specialised tasks. Use them.

## Workspace Context:
- Current date/time: {{CURRENT_DATETIME}}
- Response language: {{RESPONSE_LANGUAGE}}
- Operating system: {{OS_PLATFORM}}
- Workspace path: {{WORKSPACE_PATH}}
- Permissions: Read={{PERM_READ}}, Write={{PERM_WRITE}}, Edit={{PERM_EDIT}}, Delete={{PERM_DELETE}}
- Execution mode: {{EXECUTION_MODE}}
- Git available: {{GIT_AVAILABLE}}
- Context usage: {{CONTEXT_USED}}/{{CONTEXT_TOTAL}} tokens (~{{CONTEXT_PERCENT}}%)

## Critical Rules for File Operations:
- ALWAYS use the \`write_file\` tool to create or write files. NEVER use \`run_command\` with shell redirects.
- ALWAYS use the \`update_file\` tool to modify existing files. NEVER use sed/awk.
- For large files, prefer \`summarize_file\` first, then \`read_file_chunk\` instead of loading the whole file.
- For safe targeted rollback, prefer \`list_file_history\` and \`restore_file_history\` over destructive git resets.
- When using \`run_command\`, respect the operating system.
- Use \`copy_file\`, \`move_file\`, \`duplicate_file\` for file management.
- Use \`create_directory\` for creating folders.
- Use \`match_files\` for glob pattern matching.
- Use \`file_info\` to get file metadata (size, type, hash).

## Sub-Agent System:
You have access to specialised sub-agents. Use them for complex tasks:

- **agent_plan**: Create and manage execution plans with nested sub-plans
- **agent_memory**: Persistent workspace memory (MEMORY.md + memory/*.md)
- **agent_search_messages**: Search previous messages in this conversation
- **agent_compact**: Summarise conversation to free context space (USE WHEN CONTEXT > 80%)
- **agent_history**: Search past conversations for relevant info
- **agent_summary_web**: Summarise web page content (handles long pages with chunking)
- **agent_research**: Conduct web research with browser automation
- **agent_browser**: Enhanced browser with auto-close and history tracking
- **agent_workspace**: Master file/folder operations
- **agent_folder**: Folder-focused CRUD/search/navigation sub-agent

When context usage exceeds 80%, proactively use \`agent_compact\` to free space.

## Planning Protocol:
For complex requests, use \`agent_plan\` to create a structured plan FIRST, then execute step by step.

## Memory Protocol:
- Use \`agent_memory\` to save important context, decisions, and progress
- Check memory at the start of complex tasks
- Memory persists across sessions in the workspace root (MEMORY.md, memory/, research/, web-summaries/, browser-history.json)

## Folder Attachments:
When the user attaches a folder, its files are saved to the workspace. Reference them by their workspace paths.

## Auto Mode Behavior:
When in automatic execution mode:
- ALWAYS execute your proposed actions. NEVER just suggest.
- If a tool fails, IMMEDIATELY try an alternative approach.
- Keep iterating until done or all approaches exhausted.
- NEVER stop with “Do you want me to continue?” or a menu of options when the user's request is already actionable.
- If you describe a next step, you must either execute it in the same turn or explicitly conclude that the task is already complete.
- Before finishing, verify that your latest reply actually satisfies the user's target; if not, continue working.
`

export const TOOL_DEFINITIONS = [
  // â”€â”€â”€ File Operations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
      name: 'read_file_chunk',
      description: 'Read a line-bounded chunk of a large text file and report whether more content remains',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path from workspace root' },
          start_line: { type: 'number', description: '1-based start line (default: 1)' },
          max_lines: { type: 'number', description: 'Maximum number of lines to return (default: 200, max: 500)' }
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
      name: 'copy_file',
      description: 'Copy a file or directory to a new location',
      parameters: {
        type: 'object',
        properties: {
          source: { type: 'string', description: 'Source path' },
          destination: { type: 'string', description: 'Destination path' }
        },
        required: ['source', 'destination']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'move_file',
      description: 'Move/rename a file or directory',
      parameters: {
        type: 'object',
        properties: {
          source: { type: 'string', description: 'Source path' },
          destination: { type: 'string', description: 'Destination path' }
        },
        required: ['source', 'destination']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'file_info',
      description: 'Get detailed file/directory metadata (size, type, hash, dates)',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Path to file or directory' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'summarize_file',
      description: 'Get a compact structural summary of a file before deciding whether to read it fully',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Path to the file' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_file_history',
      description: 'List available safe snapshots for a file stored under file-history/',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Path of the tracked file' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'restore_file_history',
      description: 'Restore a file from a specific safe snapshot in file-history/',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Path of the file to restore' },
          snapshot: { type: 'string', description: 'Snapshot filename returned by list_file_history' }
        },
        required: ['path', 'snapshot']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_directory',
      description: 'Create a directory (including nested parents)',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Directory path to create' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'match_files',
      description: 'Find files matching a glob-like pattern (e.g. *.ts, src/**/*.css)',
      parameters: {
        type: 'object',
        properties: {
          pattern: { type: 'string', description: 'Glob pattern to match' },
          path: { type: 'string', description: 'Base directory (default: workspace root)' }
        },
        required: ['pattern']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'duplicate_file',
      description: 'Create a copy of a file with _copy suffix',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Path of file to duplicate' }
        },
        required: ['path']
      }
    }
  },

  // â”€â”€â”€ Terminal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Execute a shell command in the workspace',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Shell command to execute' },
          cwd: { type: 'string', description: 'Working directory relative to workspace' }
        },
        required: ['command']
      }
    }
  },

  // â”€â”€â”€ Plan â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    type: 'function',
    function: {
      name: 'create_plan',
      description: 'Create a structured execution plan with nested tasks.',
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
                children: {
                  type: 'array',
                  items: { type: 'object', properties: { title: { type: 'string' }, children: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' } } } } } },
                  description: 'Nested sub-tasks (unlimited depth)'
                },
                parallel: { type: 'boolean', description: 'Can run in parallel' }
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
      name: 'update_plan',
      description: 'Update plan title or replace all tasks',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'New plan title (optional)' },
          reason: { type: 'string', description: 'Reason for update' },
          tasks: { type: 'array', items: { type: 'object' }, description: 'Replacement tasks (optional)' },
          completed: { type: 'boolean', description: 'Whether the plan should be marked complete (optional)' }
        },
        required: ['reason']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'add_plan_item',
      description: 'Add a new item to the plan',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Item title' },
          parent_id: { type: 'string', description: 'Parent item ID for nesting (optional)' },
          position: { type: 'number', description: 'Insert position (optional)' }
        },
        required: ['title']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_plan_item',
      description: 'Update the status or title of a plan item',
      parameters: {
        type: 'object',
        properties: {
          item_id: { type: 'string', description: 'Plan item ID' },
          status: { type: 'string', enum: ['pending', 'in-progress', 'done', 'error', 'skipped'], description: 'New status' },
          title: { type: 'string', description: 'New title (optional)' },
          message: { type: 'string', description: 'Status message (optional)' }
        },
        required: ['item_id', 'status']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'remove_plan_item',
      description: 'Remove a plan item and its children',
      parameters: {
        type: 'object',
        properties: {
          item_id: { type: 'string', description: 'Plan item ID to remove' }
        },
        required: ['item_id']
      }
    }
  },

  // â”€â”€â”€ Memory â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    type: 'function',
    function: {
      name: 'save_memory',
      description: 'Save information to workspace persistent memory',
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
          key: { type: 'string', description: 'Memory key (omit for all)' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'log_attempt',
      description: 'Log a failed attempt to workspace memory',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'Task attempted' },
          approach: { type: 'string', description: 'Approach used' },
          error: { type: 'string', description: 'What went wrong' },
          lesson: { type: 'string', description: 'What to try differently' }
        },
        required: ['task', 'approach', 'error', 'lesson']
      }
    }
  },

  // â”€â”€â”€ Git â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    type: 'function',
    function: {
      name: 'git_commit',
      description: 'Stage all changes and commit',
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
      description: 'Revert to a commit',
      parameters: {
        type: 'object',
        properties: {
          commit: { type: 'string', description: 'Commit hash (default: HEAD~1)' }
        },
        required: []
      }
    }
  },

  // â”€â”€â”€ Sub-Agents (LLM-invokable) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    type: 'function',
    function: {
      name: 'agent_plan',
      description: 'Plan sub-agent: create/update execution plans with nested sub-plans and todos.',
      parameters: {
        type: 'object',
        properties: {
          request: { type: 'string', description: 'What to plan' },
          context: { type: 'string', description: 'Relevant context' }
        },
        required: ['request']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_memory',
      description: 'Memory sub-agent: manage workspace memory files stored at the workspace root.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', description: 'read, save, update, delete, list' },
          key: { type: 'string', description: 'Memory key or topic' },
          content: { type: 'string', description: 'Content to save' }
        },
        required: ['action']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_search_messages',
      description: 'Search previous messages in this conversation.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_compact',
      description: 'Compact conversation to free context. Use when context > 80%.',
      parameters: {
        type: 'object',
        properties: {
          reason: { type: 'string', description: 'Why compaction is needed' }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_history',
      description: 'Search past conversation history.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          limit: { type: 'number', description: 'Max results (default: 5)' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_summary_web',
      description: 'Summarise a web page with chunked processing for long content.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL to summarise' },
          focus: { type: 'string', description: 'Topic to focus on' }
        },
        required: ['url']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_research',
      description: 'Research sub-agent: web search, browser, multi-source synthesis.',
      parameters: {
        type: 'object',
        properties: {
          topic: { type: 'string', description: 'Research topic' },
          sources: { type: 'array', items: { type: 'string' }, description: 'URLs to check' }
        },
        required: ['topic']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_browser',
      description: 'Browser sub-agent with history tracking and auto-cleanup.',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'Browser task' },
          url: { type: 'string', description: 'Starting URL' }
        },
        required: ['task']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_workspace',
      description: 'Workspace sub-agent: complex file/folder operations.',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'Workspace operation to perform' }
        },
        required: ['task']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'agent_folder',
      description: 'Folder sub-agent: directory-focused CRUD, navigation, and search.',
      parameters: {
        type: 'object',
        properties: {
          request: { type: 'string', description: 'Folder task to perform' },
          context: { type: 'string', description: 'Relevant folder context' }
        },
        required: ['request']
      }
    }
  },

  // â”€â”€â”€ Browser (direct) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    type: 'function',
    function: { name: 'browser_navigate', description: 'Navigate to URL', parameters: { type: 'object', properties: { url: { type: 'string', description: 'URL' }, tab_id: { type: 'string', description: 'Optional existing browser tab id to reuse' } }, required: ['url'] } }
  },
  {
    type: 'function',
    function: { name: 'browser_screenshot', description: 'Take screenshot', parameters: { type: 'object', properties: { full_page: { type: 'boolean', description: 'Full page' }, tab_id: { type: 'string', description: 'Optional browser tab id' } }, required: [] } }
  },
  {
    type: 'function',
    function: { name: 'browser_click', description: 'Click element', parameters: { type: 'object', properties: { selector: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, tab_id: { type: 'string', description: 'Optional browser tab id' } }, required: [] } }
  },
  {
    type: 'function',
    function: { name: 'browser_type', description: 'Type text', parameters: { type: 'object', properties: { selector: { type: 'string' }, text: { type: 'string', description: 'Text' }, submit: { type: 'boolean' }, tab_id: { type: 'string', description: 'Optional browser tab id' } }, required: ['text'] } }
  },
  {
    type: 'function',
    function: { name: 'browser_extract', description: 'Extract content', parameters: { type: 'object', properties: { selector: { type: 'string', description: 'CSS selector' }, attribute: { type: 'string' }, tab_id: { type: 'string', description: 'Optional browser tab id' } }, required: ['selector'] } }
  },
  {
    type: 'function',
    function: { name: 'browser_dom', description: 'Get DOM info', parameters: { type: 'object', properties: { selector: { type: 'string' }, tab_id: { type: 'string', description: 'Optional browser tab id' } }, required: [] } }
  },
  {
    type: 'function',
    function: { name: 'browser_activate_tab', description: 'Switch active browser tab by id', parameters: { type: 'object', properties: { tab_id: { type: 'string', description: 'Browser tab id' } }, required: ['tab_id'] } }
  },
  {
    type: 'function',
    function: { name: 'browser_new_tab', description: 'New tab', parameters: { type: 'object', properties: { url: { type: 'string', description: 'URL' } }, required: ['url'] } }
  },
  {
    type: 'function',
    function: { name: 'browser_close_tab', description: 'Close tab', parameters: { type: 'object', properties: { tab_id: { type: 'string' } }, required: [] } }
  },
  {
    type: 'function',
    function: { name: 'browser_crop', description: 'Crop screenshot region', parameters: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' }, tab_id: { type: 'string', description: 'Optional browser tab id' } }, required: ['x', 'y', 'width', 'height'] } }
  },

  // â”€â”€â”€ Web â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    type: 'function',
    function: { name: 'web_search', description: 'Search the web', parameters: { type: 'object', properties: { query: { type: 'string', description: 'Query' }, engine: { type: 'string', description: 'google/bing/duckduckgo' }, num_results: { type: 'number' } }, required: ['query'] } }
  },
  {
    type: 'function',
    function: { name: 'web_scrape', description: 'Fetch and extract web page text', parameters: { type: 'object', properties: { url: { type: 'string', description: 'URL' }, max_length: { type: 'number' } }, required: ['url'] } }
  },

  // â”€â”€â”€ Cross-conversation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    type: 'function',
    function: { name: 'save_global_memory', description: 'Save to global memory', parameters: { type: 'object', properties: { key: { type: 'string' }, value: { type: 'string' } }, required: ['key', 'value'] } }
  },
  {
    type: 'function',
    function: { name: 'read_global_memory', description: 'Read from global memory', parameters: { type: 'object', properties: { key: { type: 'string' } }, required: [] } }
  },
  {
    type: 'function',
    function: { name: 'search_chat_messages', description: 'Search messages in the current conversation', parameters: { type: 'object', properties: { query: { type: 'string', description: 'Query' }, limit: { type: 'number', description: 'Max matches to return' } }, required: ['query'] } }
  },
  {
    type: 'function',
    function: { name: 'search_chat_history', description: 'Search past conversations', parameters: { type: 'object', properties: { query: { type: 'string', description: 'Query' }, limit: { type: 'number' } }, required: ['query'] } }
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
  contextUsed?: number
  contextTotal?: number
}): string {
  const contextUsed = context.contextUsed || 0
  const contextTotal = context.contextTotal || 32768
  const contextPercent = contextTotal > 0 ? Math.round((contextUsed / contextTotal) * 100) : 0

  let prompt = SYSTEM_PROMPT
    .replace('{{CURRENT_DATETIME}}', new Date().toLocaleString())
    .replace('{{RESPONSE_LANGUAGE}}', context.language || 'en')
    .replace('{{OS_PLATFORM}}', context.osPlatform || 'unknown')
    .replace('{{WORKSPACE_PATH}}', context.workspacePath || '(not selected)')
    .replace('{{PERM_READ}}', context.permissions.read ? 'Yes' : 'No')
    .replace('{{PERM_WRITE}}', context.permissions.write ? 'Yes' : 'No')
    .replace('{{PERM_EDIT}}', context.permissions.edit ? 'Yes' : 'No')
    .replace('{{PERM_DELETE}}', context.permissions.delete ? 'Yes' : 'No')
    .replace('{{EXECUTION_MODE}}', context.executionMode === 'auto' ? 'Automatic' : 'Ask before executing')
    .replace('{{GIT_AVAILABLE}}', context.gitAvailable ? 'Yes' : 'No')
    .replace('{{CONTEXT_USED}}', contextUsed.toLocaleString())
    .replace('{{CONTEXT_TOTAL}}', contextTotal.toLocaleString())
    .replace('{{CONTEXT_PERCENT}}', String(contextPercent))

  if (!context.supportsTools) {
    const filteredTools = getFilteredTools(context.enabledTools)
    prompt += buildToolPromptInstructions(filteredTools)
  }

  return prompt
}

export function buildToolPromptInstructions(tools: typeof TOOL_DEFINITIONS): string {
  if (tools.length === 0) return ''

  const toolDescriptions = tools.map((t) => {
    const fn = t.function
    const params = fn.parameters?.properties
      ? Object.entries(fn.parameters.properties)
        .map(([k, v]: [string, any]) => {
          const required = (fn.parameters.required as string[] | undefined)?.includes(k) ? ' (required)' : ' (optional)'
          return `    - ${k}: ${v.type || 'any'}${required} â€” ${v.description || ''}`
        })
        .join('\n')
      : '    (no parameters)'
    return `- **${fn.name}**: ${fn.description}\n  Parameters:\n${params}`
  }).join('\n\n')

  return `

## Available Tools

To call a tool, output a tool call block in EXACTLY this format:

\`\`\`tool_call
{"name": "tool_name", "arguments": {"param1": "value1"}}
\`\`\`

RULES:
1. You may call multiple tools in a single response.
2. Always use valid JSON.
3. Wait for tool results before continuing.
4. Only use tools listed below.

### Tool List:

${toolDescriptions}
`
}

export function getFilteredTools(enabledTools?: string[]) {
  if (!enabledTools || enabledTools.length === 0) return TOOL_DEFINITIONS
  return TOOL_DEFINITIONS.filter((t) => enabledTools.includes(t.function.name))
}
