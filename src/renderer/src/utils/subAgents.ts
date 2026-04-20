/**
 * Sub-Agent System for Acnoryx.
 *
 * Sub-agents are specialised mini-agents, each with a focused system prompt
 * and a limited set of MCP tools.  They are invoked either:
 *   - by the system automatically (category = 'system'), or
 *   - by the main LLM as a tool call (category = 'llm').
 *
 * Each sub-agent runs an independent LLM loop (max iterations configurable)
 * and returns a text result.
 */

import type { SubAgentDefinition, SubAgentType, SubAgentTask, SubAgentToolStep, ToolCall, ToolResult } from '@/types'
import { sendLLMRequest } from '@/utils/api'
import { executeTool, parseToolCalls, formatToolResults } from '@/utils/toolExecutor'

// ─── Sub-Agent Definitions ─────────────────────────────────────

export const SUB_AGENT_DEFS: Record<SubAgentType, SubAgentDefinition> = {
  analytic: {
    type: 'analytic',
    category: 'system',
    label: 'Analytic',
    description: 'Analyses user request, scans workspace, determines if planning is needed, checks if plan should be updated or dropped.',
    allowedTools: ['read_file', 'list_directory', 'search_files', 'read_memory'],
    systemPrompt: `You are an analytic sub-agent. Your job:
1. Analyse the user's latest message in the context of the conversation.
2. Scan the workspace if needed (use read_file / list_directory / search_files).
3. Output a JSON block with your analysis:
   {"needs_plan": true/false, "should_update_plan": true/false, "should_drop_plan": true/false, "topic_changed": true/false, "summary": "brief analysis", "suggested_plan_title": "..." }
4. Be concise. Only use tools when the request involves files/code.`
  },

  conversation_name: {
    type: 'conversation_name',
    category: 'system',
    label: 'Conversation Name',
    description: 'Auto-generates a short conversation title from the first user message.',
    allowedTools: [],
    systemPrompt: `You are a title generator sub-agent. Generate a very short title (3-6 words, no quotes) for a conversation based on the user message provided. Reply with ONLY the title, nothing else. Match the language specified.`
  },

  plan: {
    type: 'plan',
    category: 'llm',
    label: 'Plan',
    description: 'Creates, updates, and manages execution plans with nested sub-plans and todo items.',
    allowedTools: ['create_plan', 'update_plan', 'add_plan_item', 'update_plan_item', 'remove_plan_item', 'read_memory', 'save_memory'],
    systemPrompt: `You are a planning sub-agent. Your job:
1. Receive an analysis and user request.
2. Create a detailed, hierarchical plan with nested sub-items.
3. Break large tasks into smaller atomic steps.
4. Mark tasks that can run in parallel.
5. Return the plan using create_plan / update_plan tools.
6. Be thorough but concise in task descriptions.`
  },

  search_message: {
    type: 'search_message',
    category: 'llm',
    label: 'Search Messages',
    description: 'Searches and references previous messages in the current conversation.',
    allowedTools: ['search_chat_messages'],
    systemPrompt: `You are a message search sub-agent. Search through conversation messages to find relevant context. Return the most relevant excerpts with their timestamps.`
  },

  compact: {
    type: 'compact',
    category: 'llm',
    label: 'Compact',
    description: 'Summarises conversation context to free up token space, like a checkpoint.',
    allowedTools: ['save_memory'],
    systemPrompt: `You are a context compaction sub-agent. Your job:
1. Receive the conversation so far.
2. Create a detailed but compact summary preserving:
   - Key decisions made
   - Files modified and their current state
   - Outstanding tasks
   - Important technical context
3. Return ONLY the summary text. It will replace the old messages.`
  },

  memory: {
    type: 'memory',
    category: 'llm',
    label: 'Memory',
    description: 'Manages workspace memory files in .acnoryx/ for persistent recall across sessions.',
    allowedTools: ['read_file', 'write_file', 'update_file', 'delete_file', 'list_directory', 'save_memory', 'read_memory'],
    systemPrompt: `You are a memory management sub-agent. You manage persistent memory in the workspace .acnoryx/ directory.
- MEMORY.md: main memory file for key facts
- .acnoryx/memory/*.md: topic-specific memory files
Rules:
1. Keep entries concise — bullet points, not prose.
2. Auto-create topic files when MEMORY.md gets too large (>50 entries).
3. Clean up outdated entries when instructed.
4. Always read existing memory before writing to avoid duplicates.`
  },

  history: {
    type: 'history',
    category: 'llm',
    label: 'History',
    description: 'Searches past conversation history (titles and messages from old chats).',
    allowedTools: ['search_chat_history'],
    systemPrompt: `You are a history search sub-agent. Search past conversations for relevant information. Return a concise summary of what you found.`
  },

  summary_web: {
    type: 'summary_web',
    category: 'llm',
    label: 'Summary Web',
    description: 'Summarises web page content. Can chunk long pages and produce recursive summaries.',
    allowedTools: ['web_scrape', 'write_file', 'read_file'],
    systemPrompt: `You are a web summarisation sub-agent. Your job:
1. Receive a URL and scrape its content.
2. If content is short (<3000 chars): summarise directly.
3. If content is long: chunk it, summarise each chunk, then produce a final merged summary.
4. Save summaries to .acnoryx/web-summaries/<domain>-<hash>.md for reference.
5. Return ONLY the final summary text.
6. Strip ads, navigation, footers — focus on main content.`
  },

  research: {
    type: 'research',
    category: 'llm',
    label: 'Research',
    description: 'Conducts web research using browser/search, can recurse for parallel searches.',
    allowedTools: ['web_search', 'web_scrape', 'browser_navigate', 'browser_extract', 'browser_dom', 'browser_new_tab', 'browser_close_tab', 'write_file', 'read_file'],
    systemPrompt: `You are a research sub-agent. Your job:
1. Search the web for information relevant to the query.
2. Open multiple tabs in parallel if needed.
3. Scrape and summarise findings.
4. Close tabs when done extracting information.
5. Save research notes to .acnoryx/research/<topic>.md.
6. Return a structured research report with key findings and source URLs.`
  },

  browser: {
    type: 'browser',
    category: 'llm',
    label: 'Browser',
    description: 'Enhanced browser automation — navigates, extracts, auto-closes search tabs, tracks history.',
    allowedTools: ['browser_navigate', 'browser_screenshot', 'browser_click', 'browser_type', 'browser_extract', 'browser_dom', 'browser_new_tab', 'browser_close_tab', 'browser_crop', 'write_file', 'read_file'],
    systemPrompt: `You are a browser sub-agent. Rules:
1. After extracting info from a search page, close the tab immediately.
2. Log visited pages to .acnoryx/browser-history.json with {url, title, timestamp}.
3. Take screenshots after navigation to verify page state.
4. For search-only pages: extract → close. For interactive pages: keep open.
5. Return extracted content or confirmation of actions taken.`
  },

  workspace: {
    type: 'workspace',
    category: 'llm',
    label: 'Workspace',
    description: 'Master workspace tool — file/folder CRUD, search, copy, duplicate, permissions.',
    allowedTools: ['read_file', 'write_file', 'update_file', 'delete_file', 'list_directory', 'search_files', 'copy_file', 'move_file', 'file_info', 'create_directory', 'read_memory', 'save_memory', 'run_command'],
    systemPrompt: `You are a workspace sub-agent. You handle all file and folder operations within the workspace. Use the appropriate tool for each operation. Report results clearly.`
  },

  folder: {
    type: 'folder',
    category: 'llm',
    label: 'Folder',
    description: 'Folder operations — create, list, search, manage attached folders.',
    allowedTools: ['list_directory', 'create_directory', 'search_files', 'read_file', 'delete_file', 'copy_file', 'move_file'],
    systemPrompt: `You are a folder management sub-agent. Handle directory operations: listing, creating, searching within folders, managing user-attached folder contents.`
  }
}

// ─── Sub-Agent Executor ────────────────────────────────────────

const MAX_SUB_AGENT_ITERATIONS = 10

export interface SubAgentRunOptions {
  baseUrl: string
  provider: 'ollama' | 'lmstudio'
  model: string
  workspacePath: string | null
  userMessage: string
  /** Extra context (conversation summary, analysis output, etc.) */
  context?: string
  language?: string
  signal?: AbortSignal
  /** Callback when a tool step changes */
  onToolStep?: (step: SubAgentToolStep) => void
  /** Callback for thinking text */
  onThinking?: (text: string) => void
}

/**
 * Run a sub-agent to completion.  Returns the final text result.
 */
export async function runSubAgent(
  agentType: SubAgentType,
  options: SubAgentRunOptions
): Promise<{ result: string; toolSteps: SubAgentToolStep[] }> {
  const def = SUB_AGENT_DEFS[agentType]
  if (!def) throw new Error(`Unknown sub-agent type: ${agentType}`)

  const { baseUrl, provider, model, workspacePath, userMessage, context, language, signal, onToolStep } = options
  const toolSteps: SubAgentToolStep[] = []

  // Build messages
  const langNote = language === 'vi' ? 'Respond in Vietnamese.' : 'Respond in English.'
  const sysPrompt = `${def.systemPrompt}\n\n${langNote}\nWorkspace: ${workspacePath || '(none)'}`

  const messages: { role: string; content: string }[] = [
    { role: 'system', content: sysPrompt }
  ]
  if (context) {
    messages.push({ role: 'system', content: `Context:\n${context}` })
  }
  messages.push({ role: 'user', content: userMessage })

  // Simple agents with no tools — single LLM call
  if (def.allowedTools.length === 0) {
    const result = await sendLLMRequest(baseUrl, provider, model, messages, signal || AbortSignal.timeout(30000))
    return { result, toolSteps }
  }

  // Agents with tools — iterative loop
  let iteration = 0
  while (iteration < MAX_SUB_AGENT_ITERATIONS) {
    iteration++

    const result = await sendLLMRequest(baseUrl, provider, model, messages, signal || AbortSignal.timeout(60000))

    // Parse tool calls from response
    const toolCalls = parseToolCalls(result)

    // Filter to allowed tools only
    const allowed = toolCalls.filter((tc) => def.allowedTools.includes(tc.name))

    if (allowed.length === 0) {
      // No more tool calls — return the result
      return { result, toolSteps }
    }

    // Execute tools
    messages.push({ role: 'assistant', content: result })

    const results: ToolResult[] = []
    for (const tc of allowed) {
      const step: SubAgentToolStep = {
        id: crypto.randomUUID(),
        toolName: tc.name,
        label: tc.name.replace(/_/g, ' '),
        status: 'running',
        detail: JSON.stringify(tc.arguments).slice(0, 80),
        timestamp: Date.now()
      }
      toolSteps.push(step)
      onToolStep?.(step)

      try {
        const res = await executeTool(tc, workspacePath)
        results.push(res)
        step.status = res.success ? 'done' : 'error'
      } catch (err) {
        results.push({ toolCallId: tc.id, name: tc.name, result: `Error: ${err}`, success: false })
        step.status = 'error'
      }
      onToolStep?.(step)
    }

    messages.push({ role: 'system', content: formatToolResults(results) })
  }

  // Reached max iterations — return last assistant message
  const lastAssistant = messages.filter((m) => m.role === 'assistant').pop()
  return { result: lastAssistant?.content || '(sub-agent reached max iterations)', toolSteps }
}

/**
 * Run the ConversationName sub-agent (system, fire-and-forget).
 */
export async function runConversationNameAgent(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  userMessage: string,
  language = 'en'
): Promise<string> {
  const langName = language === 'vi' ? 'Vietnamese' : 'English'
  const def = SUB_AGENT_DEFS.conversation_name
  try {
    const result = await sendLLMRequest(baseUrl, provider, model, [
      { role: 'system', content: `${def.systemPrompt}\nLanguage: ${langName}` },
      { role: 'user', content: userMessage.slice(0, 300) }
    ], AbortSignal.timeout(15000))
    return result.replace(/^["']+|["']+$/g, '').trim().slice(0, 60) || ''
  } catch {
    return ''
  }
}

/**
 * Run the Analytic sub-agent (system, after each user message).
 */
export async function runAnalyticAgent(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  workspacePath: string | null,
  userMessage: string,
  conversationSummary: string,
  currentPlanTitle: string | null,
  language = 'en'
): Promise<{ needsPlan: boolean; shouldUpdatePlan: boolean; shouldDropPlan: boolean; topicChanged: boolean; summary: string; suggestedPlanTitle?: string }> {
  const { result } = await runSubAgent('analytic', {
    baseUrl, provider, model, workspacePath,
    userMessage,
    context: `Conversation summary: ${conversationSummary}\nCurrent plan: ${currentPlanTitle || '(none)'}`,
    language
  })

  // Parse JSON from result
  try {
    const jsonMatch = result.match(/\{[\s\S]*?\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        needsPlan: !!parsed.needs_plan,
        shouldUpdatePlan: !!parsed.should_update_plan,
        shouldDropPlan: !!parsed.should_drop_plan,
        topicChanged: !!parsed.topic_changed,
        summary: parsed.summary || result,
        suggestedPlanTitle: parsed.suggested_plan_title
      }
    }
  } catch { /* parse failed */ }

  return { needsPlan: false, shouldUpdatePlan: false, shouldDropPlan: false, topicChanged: false, summary: result }
}

/**
 * Run the Compact sub-agent to summarise conversation.
 */
export async function runCompactAgent(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  messages: { role: string; content: string }[],
  language = 'en'
): Promise<string> {
  const conversationText = messages
    .filter((m) => m.role !== 'system')
    .map((m) => `[${m.role}]: ${m.content.slice(0, 500)}`)
    .join('\n---\n')

  const { result } = await runSubAgent('compact', {
    baseUrl, provider, model,
    workspacePath: null,
    userMessage: `Summarise this conversation:\n\n${conversationText}`,
    language
  })
  return result
}
