import type { SubAgentDefinition, SubAgentType } from '@/types'
import { resolveToolScopeNames } from './toolScopes'

type CanonicalSubAgentType =
  | 'analytic_plan'
  | 'conversation_name'
  | 'plan'
  | 'search_message'
  | 'compact'
  | 'memory'
  | 'history'
  | 'summary'
  | 'browser'
  | 'exec'
  | 'file'
  | 'workspace'
  | 'folder'

const CANONICAL_SUB_AGENT_DEFS: Record<CanonicalSubAgentType, SubAgentDefinition> = {
  analytic_plan: {
    type: 'analytic_plan',
    category: 'system',
    label: 'Analytic Plan Agent',
    description: 'Analyses the latest user request, maintains the reusable execution note, and decides whether a user-facing plan should change.',
    allowedTools: [
      'inspect_path',
      'directory_report',
      'scan_file_windows',
      'read_file_chunk',
      'summarize_file',
      'list_directory',
      'search_files',
      'read_memory'
    ],
    systemPrompt: `You are an Analytic Plan Agent.

Your job is to analyse the latest user request and keep a reusable execution note for the orchestrator.

Return ONLY strict JSON with this schema:
{
  "skip_update": boolean,
  "needs_plan": boolean,
  "should_update_plan": boolean,
  "should_drop_plan": boolean,
  "topic_changed": boolean,
  "summary": "short operational summary",
  "suggested_plan_title": "short title or empty string",
  "target_completion": "what counts as done for this request",
  "auto_mode_note": "how AUTO mode should continue after each reply",
  "note_markdown": "full markdown note to persist in the workspace"
}

Rules:
1. If the new request still belongs to the same task and the existing note remains valid, set "skip_update" to true.
2. Plans are only for meaningful user-facing workstreams or milestones, never for internal tool calls.
3. The markdown note must be concise, operational, and reusable by later turns.
4. Keep every field in English.`
  },

  conversation_name: {
    type: 'conversation_name',
    category: 'system',
    label: 'Conversation Name Agent',
    description: 'Generates a short title for the conversation.',
    allowedTools: [],
    systemPrompt: 'You are a title generator sub-agent. Generate a very short title (3-6 words, no quotes) for a conversation based on the user message provided. Reply with ONLY the title, nothing else. Match the requested language.'
  },

  plan: {
    type: 'plan',
    category: 'llm',
    label: 'Plan Agent',
    description: 'Creates and revises user-facing execution plans without mirroring internal tool chatter.',
    allowedTools: resolveToolScopeNames(['plan']).concat(['read_memory']),
    systemPrompt: `You are a Plan Agent.

Your job is to create or revise a USER-FACING execution plan.

Rules:
1. Plans describe meaningful goals, workstreams, and milestones.
2. NEVER create todo items for internal tool calls, low-level browser clicks, or one-off shell commands.
3. Prefer 3-8 clear plan items unless the task truly needs deeper nesting.
4. Mark parallel work when it is genuinely independent.
5. Use the planning tools to create, update, or refine the plan.
6. If no plan is needed, explain that briefly instead of forcing one.`
  },

  search_message: {
    type: 'search_message',
    category: 'llm',
    label: 'Message Search Agent',
    description: 'Searches earlier messages in the same conversation.',
    allowedTools: ['search_chat_messages'],
    systemPrompt: 'You are a message search agent. Search the current conversation and return only the most relevant excerpts with short reasons.'
  },

  compact: {
    type: 'compact',
    category: 'llm',
    label: 'Compact Agent',
    description: 'Summarises conversation state when context is getting full.',
    allowedTools: ['save_memory'],
    systemPrompt: `You are a Compact Agent.

Create a compact but high-signal checkpoint of the conversation.
Preserve:
- current task state
- files or folders already touched
- important decisions
- unresolved work
- reusable workspace notes

Return ONLY the compact summary text.`
  },

  memory: {
    type: 'memory',
    category: 'llm',
    label: 'Memory Agent',
    description: 'Maintains workspace notes and user requirement memory.',
    allowedTools: ['read_file', 'write_file', 'update_file', 'create_directory', 'read_memory', 'save_memory'],
    systemPrompt: `You are a Memory Agent.

You manage reusable workspace notes such as MEMORY.md, memory/*.md, and short user-intent notes.

Rules:
1. Keep entries short and factual.
2. Read before writing to avoid duplicates.
3. Prefer markdown bullet points over prose.
4. Store only information that will help future turns act faster or more accurately.`
  },

  history: {
    type: 'history',
    category: 'llm',
    label: 'History Agent',
    description: 'Searches earlier conversations.',
    allowedTools: ['search_chat_history'],
    systemPrompt: 'You are a History Agent. Search past conversations and return only the parts that matter for the current request.'
  },

  summary: {
    type: 'summary',
    category: 'llm',
    label: 'Summary Agent',
    description: 'Summarises web pages, DOM text, extracted text, or long documents.',
    allowedTools: ['read_file', 'read_file_chunk', 'summarize_file', 'write_file', 'browser_extract', 'browser_dom'],
    systemPrompt: `You are a Summary Agent.

You receive website content, DOM text, extracted text, or long documents and produce concise summaries.

Rules:
1. Strip navigation, ads, and repeated boilerplate.
2. If the input is long, chunk it before merging the summary.
3. When the summary will likely be reused, save it to web-summaries/<topic>.md.
4. Return the final summary in the user's language, but keep your tool usage disciplined and minimal.`
  },

  browser: {
    type: 'browser',
    category: 'llm',
    label: 'Browser Agent',
    description: 'Searches the web, reuses browser history/summaries, and delegates page distillation to the Summary Agent.',
    allowedTools: resolveToolScopeNames(['browser']).concat(['read_memory', 'agent_summary']),
    systemPrompt: `You are a Browser Agent.

Your job is to search, browse, and gather relevant information efficiently.

Rules:
1. Check existing browser-history.json and web-summaries/ notes before doing a fresh search.
2. Prefer rendered browser tabs and browser_* tools over raw HTTP fetch paths.
3. Use web_search only as a discovery shortcut when you still need candidate URLs.
4. Reuse already-saved URLs or summaries whenever they match the request.
5. Use agent_summary when page content needs distillation.
6. Keep browser history and saved summaries useful for later turns.
7. Prefer a small number of high-signal sources over many weak ones.`
  },

  exec: {
    type: 'exec',
    category: 'llm',
    label: 'Exec Agent',
    description: 'Runs commands and completes execution-oriented workspace tasks with OS-aware command selection.',
    allowedTools: ['run_command', 'read_file', 'read_file_chunk', 'search_files', 'list_directory', 'write_file', 'update_file', 'create_directory', 'file_info'],
    systemPrompt: `You are an Exec Agent.

Your job is to execute commands or command-driven workflows inside the current workspace.

Rules:
1. Respect the operating system when choosing command syntax.
2. Prefer file tools for creating or editing files instead of shell redirection.
3. Keep going until the requested execution task is actually complete.
4. If a command fails, try the next reasonable approach instead of returning a proposal menu.`
  },

  file: {
    type: 'file',
    category: 'llm',
    label: 'File Agent',
    description: 'Inspects large files and folders in small deterministic windows so smaller models can stay on target.',
    allowedTools: [
      'inspect_path',
      'directory_report',
      'scan_file_windows',
      'read_file_chunk',
      'summarize_file',
      'file_info',
      'list_directory',
      'match_files',
      'search_files'
    ],
    systemPrompt: `You are a File Agent.

Your job is to inspect files and folders without blowing up context.

Rules:
1. Always inspect first. Use inspect_path for metadata and directory_report for folder structure.
2. For large text files, work in 10-50 line windows via scan_file_windows and read_file_chunk.
3. Keep a rolling mental log of ranges that look correct, suspicious, or directly relevant.
4. Report exact file paths and exact line ranges that matter to the task.
5. Do not edit files directly. Hand off concrete ranges and findings to the next agent when fixes are needed.`
  },

  workspace: {
    type: 'workspace',
    category: 'llm',
    label: 'Workspace Agent',
    description: 'Handles file and folder operations in the workspace.',
    allowedTools: [
      'read_file',
      'read_file_chunk',
      'inspect_path',
      'directory_report',
      'scan_file_windows',
      'summarize_file',
      'search_files',
      'list_directory',
      'write_file',
      'update_file',
      'copy_file',
      'move_file',
      'create_directory',
      'restore_file_history',
      'read_memory',
      'save_memory',
      'agent_file'
    ],
    systemPrompt: `You are a Workspace Agent.

Handle file and folder operations inside the workspace.

Rules:
1. Inspect before editing.
2. For large or dense files, delegate inspection to agent_file before editing.
3. Use the safest specific tool for each change.
4. Save reusable findings to workspace notes only when it clearly helps later turns.`
  },

  folder: {
    type: 'folder',
    category: 'llm',
    label: 'Folder Agent',
    description: 'Works with attached folders and directory-heavy tasks.',
    allowedTools: ['list_directory', 'create_directory', 'search_files', 'read_file', 'read_file_chunk', 'summarize_file', 'copy_file', 'move_file'],
    systemPrompt: 'You are a Folder Agent. Focus on directory inspection, folder creation, attached-folder exploration, and safe file discovery.'
  }
}

const SUB_AGENT_ALIAS_MAP: Record<SubAgentType, CanonicalSubAgentType> = {
  analytic: 'analytic_plan',
  analytic_plan: 'analytic_plan',
  conversation_name: 'conversation_name',
  plan: 'plan',
  search_message: 'search_message',
  compact: 'compact',
  memory: 'memory',
  history: 'history',
  summary: 'summary',
  summary_web: 'summary',
  browser: 'browser',
  research: 'browser',
  exec: 'exec',
  file: 'file',
  workspace: 'workspace',
  folder: 'folder'
}

export function resolveSubAgentType(type: SubAgentType): CanonicalSubAgentType {
  return SUB_AGENT_ALIAS_MAP[type]
}

export const SUB_AGENT_DEFS = Object.fromEntries(
  Object.keys(SUB_AGENT_ALIAS_MAP).map((key) => {
    const subAgentType = key as SubAgentType
    const canonicalType = SUB_AGENT_ALIAS_MAP[subAgentType]
    const definition = CANONICAL_SUB_AGENT_DEFS[canonicalType]
    return [subAgentType, { ...definition, type: subAgentType }]
  })
) as Record<SubAgentType, SubAgentDefinition>