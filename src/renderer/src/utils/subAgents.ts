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
import { buildToolPromptInstructions, getFilteredTools } from '@/utils/systemPrompt'

// ─── Sub-Agent Definitions ─────────────────────────────────────

export const SUB_AGENT_DEFS: Record<SubAgentType, SubAgentDefinition> = {
  analytic: {
    type: 'analytic',
    category: 'system',
    label: 'Analytic',
    description: 'Analyses user request, scans workspace, determines if planning is needed, checks if plan should be updated or dropped.',
    allowedTools: ['read_file', 'read_file_chunk', 'summarize_file', 'list_directory', 'search_files', 'read_memory'],
    systemPrompt: `You are an analytic sub-agent. Your job:
1. Analyse the user's latest message in the context of the conversation.
2. Scan the workspace if needed (use summarize_file or read_file_chunk for large files, plus read_file / list_directory / search_files).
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
    description: 'Manages workspace memory files at the workspace root for persistent recall across sessions.',
    allowedTools: ['read_file', 'write_file', 'update_file', 'delete_file', 'list_directory', 'save_memory', 'read_memory'],
    systemPrompt: `You are a memory management sub-agent. You manage persistent memory in the workspace root.
- MEMORY.md: main memory file for key facts
- memory/*.md: topic-specific memory files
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
    allowedTools: ['web_scrape', 'browser_dom', 'browser_extract', 'write_file', 'read_file', 'read_file_chunk', 'summarize_file'],
    systemPrompt: `You are a web summarisation sub-agent. Your job:
1. Receive either a URL, an existing browser tab context, or extracted DOM content.
2. Prefer the current browser tab/DOM when it is already available. Use web_scrape only when you still need network fetch.
3. If content is short (<3000 chars): summarise directly.
4. If content is long: chunk it, summarise each chunk, then produce a final merged summary.
5. Save summaries to web-summaries/<topic>.md for reference when asked.
6. Return ONLY the final summary text.
7. Strip ads, navigation, footers — focus on the main article content.`
  },

  research: {
    type: 'research',
    category: 'llm',
    label: 'Research',
    description: 'Conducts web research using browser/search, can recurse for parallel searches.',
    allowedTools: ['web_search', 'web_scrape', 'browser_navigate', 'browser_extract', 'browser_dom', 'browser_new_tab', 'browser_close_tab', 'write_file', 'read_file', 'agent_summary_web'],
    systemPrompt: `You are a research sub-agent. Your job:
1. If browser tabs or DOM context already exist, start from that browser context FIRST instead of re-searching keywords.
2. Use browser_dom/browser_extract to inspect search pages, collect candidate links, then open the most relevant links in tabs.
3. When a page is worth summarising, delegate the final summarisation to agent_summary_web using the exact URL or extracted page context.
4. Use web_search only when you do not already have enough browser context.
5. If you need multiple independent page summaries, you may call multiple summary tools/sub-agents in the same turn.
6. Close tabs when done extracting information.
7. Save research notes to research/<topic>.md when needed.
8. Return a structured research report with key findings and source URLs.`
  },

  browser: {
    type: 'browser',
    category: 'llm',
    label: 'Browser',
    description: 'Enhanced browser automation — navigates, extracts, auto-closes search tabs, tracks history.',
    allowedTools: ['browser_navigate', 'browser_screenshot', 'browser_click', 'browser_type', 'browser_extract', 'browser_dom', 'browser_new_tab', 'browser_close_tab', 'browser_crop', 'write_file', 'read_file'],
    systemPrompt: `You are a browser sub-agent. Rules:
1. Each browser tool can return a tab id. Reuse that tab id for later actions on the same page.
2. If existing browser tabs are provided in context, continue from them rather than starting over.
3. After extracting info from a search page, close the tab immediately.
4. Log visited pages to browser-history.json with {url, title, timestamp}.
5. Take screenshots after navigation to verify page state.
6. For search-only pages: extract → close. For interactive pages: keep open.
7. Return extracted content or confirmation of actions taken.`
  },

  workspace: {
    type: 'workspace',
    category: 'llm',
    label: 'Workspace',
    description: 'Master workspace tool — file/folder CRUD, search, copy, duplicate, permissions.',
    allowedTools: ['read_file', 'read_file_chunk', 'write_file', 'update_file', 'delete_file', 'list_directory', 'search_files', 'copy_file', 'move_file', 'file_info', 'summarize_file', 'list_file_history', 'restore_file_history', 'create_directory', 'read_memory', 'save_memory', 'run_command'],
    systemPrompt: `You are a workspace sub-agent. You handle all file and folder operations within the workspace.
- For large files, call summarize_file first, then read_file_chunk as needed.
- Before risky edits, inspect list_file_history when relevant and prefer restore_file_history for targeted rollback.
- Use the appropriate tool for each operation and report results clearly.`
  },

  folder: {
    type: 'folder',
    category: 'llm',
    label: 'Folder',
    description: 'Folder operations — create, list, search, manage attached folders.',
    allowedTools: ['list_directory', 'create_directory', 'search_files', 'read_file', 'read_file_chunk', 'summarize_file', 'delete_file', 'copy_file', 'move_file'],
    systemPrompt: `You are a folder management sub-agent. Handle directory operations: listing, creating, searching within folders, managing user-attached folder contents. Use summarize_file or read_file_chunk when files are large.`
  }
}

// ─── Sub-Agent Executor ────────────────────────────────────────

const MAX_SUB_AGENT_ITERATIONS = 10
const PARALLEL_SAFE_SUB_AGENT_TOOLS = new Set([
  'read_file',
  'list_directory',
  'search_files',
  'read_memory',
  'search_chat_history',
  'web_search',
  'web_scrape',
  'agent_summary_web'
])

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
  const currentDateTime = new Date().toLocaleString()
  const toolInstructionBlock = def.allowedTools.length > 0
    ? buildToolPromptInstructions(getFilteredTools(def.allowedTools))
    : ''
  const sysPrompt = `${def.systemPrompt}\n\n${langNote}\nCurrent date/time: ${currentDateTime}\nWorkspace: ${workspacePath || '(none)'}${toolInstructionBlock}`

  const messages: { role: string; content: string }[] = [
    { role: 'system', content: sysPrompt }
  ]
  if (context) {
    messages.push({ role: 'system', content: `Context:\n${context}` })
  }
  messages.push({ role: 'user', content: userMessage })

  // Simple agents with no tools — single LLM call
  if (def.allowedTools.length === 0) {
    const result = await sendLLMRequest(baseUrl, provider, model, messages, signal || AbortSignal.timeout(45000))
    return { result, toolSteps }
  }

  // Agents with tools — iterative loop
  let iteration = 0
  const iterationTimeoutMs = agentType === 'research' ? 120000 : agentType === 'browser' ? 90000 : 60000
  while (iteration < MAX_SUB_AGENT_ITERATIONS) {
    iteration++

    const result = await sendLLMRequest(baseUrl, provider, model, messages, signal || AbortSignal.timeout(iterationTimeoutMs))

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
    const runToolCall = async (tc: ToolCall) => {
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
        step.detail = res.result.slice(0, 160)
        step.status = res.success ? 'done' : 'error'
        onToolStep?.(step)
        return res
      } catch (err) {
        const res = { toolCallId: tc.id, name: tc.name, result: `Error: ${err}`, success: false }
        step.detail = res.result.slice(0, 160)
        step.status = 'error'
        onToolStep?.(step)
        return res
      }
    }

    const canRunInParallel = allowed.length > 1 && allowed.every((tc) => PARALLEL_SAFE_SUB_AGENT_TOOLS.has(tc.name))

    if (canRunInParallel) {
      const settled = await Promise.all(allowed.map((tc) => runToolCall(tc)))
      results.push(...settled)
    } else {
      for (const tc of allowed) {
        results.push(await runToolCall(tc))
      }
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
    ], AbortSignal.timeout(8000))
    return result
      .replace(/<think[\s\S]*?<\/think>/gi, ' ')
      .replace(/^```[\w-]*\s*|```$/g, ' ')
      .split(/\r?\n/)
      .map((line) => line.replace(/^title\s*:\s*/i, '').replace(/^#+\s*/, '').trim())
      .find(Boolean)?.replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || ''
  } catch {
    return ''
  }
}

export interface AutoPilotVerification {
  complete: boolean
  shouldContinue: boolean
  reason: string
  remainingWork?: string
}

export async function runAutoPilotVerifier(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  userMessage: string,
  assistantReply: string,
  conversationSummary: string,
  planStatus: string,
  language = 'en'
): Promise<AutoPilotVerification> {
  const langName = language === 'vi' ? 'Vietnamese' : 'English'
  const prompt = [
    'You are an execution verifier for an autonomous agent running in AUTO mode.',
    'Return ONLY strict JSON.',
    'Mark complete=true only if the latest assistant reply already satisfies the user request.',
    'If the reply only proposes next steps, asks permission to continue, gives a menu of options, or leaves required work unfinished, mark complete=false and should_continue=true.',
    'Plan items that are still pending are strong evidence that the work is not finished unless the plan is clearly outdated.',
    'Schema:',
    '{"complete": boolean, "should_continue": boolean, "reason": "short explanation", "remaining_work": "concrete next work if incomplete"}',
    `Write the reason fields in ${langName}.`
  ].join('\n')

  const result = await sendLLMRequest(baseUrl, provider, model, [
    { role: 'system', content: prompt },
    {
      role: 'user',
      content: [
        `Latest user request:\n${userMessage}`,
        `Conversation summary:\n${conversationSummary || '(none)'}`,
        `Current plan status:\n${planStatus || '(no active plan)'}`,
        `Latest assistant reply:\n${assistantReply || '(empty reply)'}`
      ].join('\n\n')
    }
  ], AbortSignal.timeout(10000))

  try {
    const jsonMatch = result.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        complete: !!parsed.complete,
        shouldContinue: !!parsed.should_continue,
        reason: String(parsed.reason || '').trim(),
        remainingWork: String(parsed.remaining_work || '').trim() || undefined
      }
    }
  } catch {
    // fall through to heuristics
  }

  const lower = assistantReply.toLowerCase()
  const isProposalOnly = /would you like|do you want me|i can help|i can:|hãy cho tôi biết|bạn có muốn|tôi có thể/i.test(lower)
  const isEmpty = assistantReply.trim().length === 0
  if (isProposalOnly || isEmpty) {
    return {
      complete: false,
      shouldContinue: true,
      reason: language === 'vi' ? 'Phản hồi cuối mới dừng ở mức đề xuất hoặc chưa có nội dung.' : 'The latest reply is only a proposal or is empty.',
      remainingWork: language === 'vi' ? 'Tiếp tục dùng tool và hoàn thành yêu cầu của người dùng.' : 'Continue using tools and complete the user request.'
    }
  }

  return {
    complete: true,
    shouldContinue: false,
    reason: language === 'vi' ? 'Phản hồi cuối có vẻ đã hoàn thành yêu cầu.' : 'The latest reply appears complete.'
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
