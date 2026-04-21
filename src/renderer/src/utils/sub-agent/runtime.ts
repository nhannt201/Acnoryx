import type { SubAgentToolStep, SubAgentType, ToolCall, ToolResult } from '@/types'
import { sendLLMRequest } from '@/utils/api'
import { executeTool, formatToolResults, parseToolCalls } from '@/utils/toolExecutor'
import { buildToolPromptInstructions, getFilteredTools } from '@/utils/toolCatalog'
import { ANALYTIC_PLAN_NOTE_PATH, readWorkspaceNote } from './notes'
import { resolveSubAgentType, SUB_AGENT_DEFS } from './catalog'

const MAX_SUB_AGENT_ITERATIONS = 10
const PARALLEL_SAFE_SUB_AGENT_TOOLS = new Set([
  'read_file',
  'read_file_chunk',
  'list_directory',
  'inspect_path',
  'directory_report',
  'scan_file_windows',
  'search_files',
  'read_memory',
  'search_chat_history',
  'search_chat_messages',
  'web_search',
  'browser_extract',
  'browser_dom',
  'agent_summary'
])

function buildRuntimeContext(workspacePath: string | null, language?: string): string {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown'
  const currentDateTime = new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    dateStyle: 'full',
    timeStyle: 'long'
  }).format(new Date())

  return [
    `Current date/time: ${currentDateTime}`,
    `Current timezone: ${timeZone}`,
    `Operating system: ${navigator.platform || 'unknown'}`,
    `Workspace path: ${workspacePath || '(none)'}`
  ].join('\n')
}

export interface SubAgentRunOptions {
  baseUrl: string
  provider: 'ollama' | 'lmstudio'
  model: string
  workspacePath: string | null
  userMessage: string
  context?: string
  language?: string
  signal?: AbortSignal
  enabledTools?: string[]
  onToolStep?: (step: SubAgentToolStep) => void
  onThinking?: (text: string) => void
}

export async function runSubAgent(
  agentType: SubAgentType,
  options: SubAgentRunOptions
): Promise<{ result: string; toolSteps: SubAgentToolStep[] }> {
  const resolvedType = resolveSubAgentType(agentType)
  const definition = SUB_AGENT_DEFS[resolvedType]
  const { baseUrl, provider, model, workspacePath, userMessage, context, language, signal, enabledTools, onToolStep } = options
  const toolSteps: SubAgentToolStep[] = []
  const scopedAllowedTools = enabledTools && enabledTools.length > 0
    ? definition.allowedTools.filter((toolName) => enabledTools.includes(toolName))
    : definition.allowedTools

  const langNote = language === 'vi' ? 'Respond in Vietnamese.' : 'Respond in English.'
  const toolInstructionBlock = scopedAllowedTools.length > 0
    ? buildToolPromptInstructions(getFilteredTools(scopedAllowedTools))
    : ''
  const sysPrompt = [
    definition.systemPrompt,
    langNote,
    buildRuntimeContext(workspacePath, language),
    toolInstructionBlock
  ].filter(Boolean).join('\n\n')

  const messages: Array<{ role: string; content: string }> = [
    { role: 'system', content: sysPrompt }
  ]

  if (context) {
    messages.push({ role: 'system', content: `Context:\n${context}` })
  }
  messages.push({ role: 'user', content: userMessage })

  if (scopedAllowedTools.length === 0) {
    const result = await sendLLMRequest(baseUrl, provider, model, messages, signal || AbortSignal.timeout(45000))
    return { result, toolSteps }
  }

  let iteration = 0
  const iterationTimeoutMs = resolvedType === 'browser'
    ? 90000
    : resolvedType === 'exec'
      ? 90000
      : resolvedType === 'file'
        ? 75000
        : 60000

  while (iteration < MAX_SUB_AGENT_ITERATIONS) {
    iteration++

    const result = await sendLLMRequest(baseUrl, provider, model, messages, signal || AbortSignal.timeout(iterationTimeoutMs))
    const toolCalls = parseToolCalls(result)
    const allowed = toolCalls.filter((call) => scopedAllowedTools.includes(call.name))

    if (allowed.length === 0) {
      return { result, toolSteps }
    }

    messages.push({ role: 'assistant', content: result })

    const results: ToolResult[] = []
    const runToolCall = async (toolCall: ToolCall) => {
      const step: SubAgentToolStep = {
        id: crypto.randomUUID(),
        toolName: toolCall.name,
        label: toolCall.name.replace(/_/g, ' '),
        status: 'running',
        detail: JSON.stringify(toolCall.arguments).slice(0, 120),
        timestamp: Date.now()
      }
      toolSteps.push(step)
      onToolStep?.(step)

      try {
        const result = await executeTool(toolCall, workspacePath)
        step.detail = result.result.slice(0, 180)
        step.status = result.success ? 'done' : 'error'
        onToolStep?.(step)
        return result
      } catch (error) {
        const result = {
          toolCallId: toolCall.id,
          name: toolCall.name,
          result: `Error: ${error instanceof Error ? error.message : String(error)}`,
          success: false
        }
        step.detail = result.result.slice(0, 180)
        step.status = 'error'
        onToolStep?.(step)
        return result
      }
    }

    const canRunInParallel = allowed.length > 1 && allowed.every((call) => PARALLEL_SAFE_SUB_AGENT_TOOLS.has(call.name))
    if (canRunInParallel) {
      results.push(...await Promise.all(allowed.map((call) => runToolCall(call))))
    } else {
      for (const toolCall of allowed) {
        results.push(await runToolCall(toolCall))
      }
    }

    messages.push({ role: 'system', content: formatToolResults(results) })
  }

  const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant')
  return { result: lastAssistant?.content || '(sub-agent reached max iterations)', toolSteps }
}

export async function runConversationNameAgent(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  userMessage: string,
  language = 'en'
): Promise<string> {
  const langName = language === 'vi' ? 'Vietnamese' : 'English'
  const definition = SUB_AGENT_DEFS.conversation_name
  try {
    const result = await sendLLMRequest(baseUrl, provider, model, [
      { role: 'system', content: `${definition.systemPrompt}\nLanguage: ${langName}` },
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
  analyticNote: string,
  language = 'en'
): Promise<AutoPilotVerification> {
  const langName = language === 'vi' ? 'Vietnamese' : 'English'
  const prompt = [
    'You are an execution verifier for an autonomous orchestrator running in AUTO mode.',
    'Return ONLY strict JSON.',
    'Mark complete=true only if the latest assistant reply already satisfies the user request and matches the analytic note.',
    'If the reply only proposes next steps, asks permission, or leaves required work unfinished, mark complete=false and should_continue=true.',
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
        `Analytic note:\n${analyticNote || '(none)'}`,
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
    // Fall back to heuristics below.
  }

  const lower = assistantReply.toLowerCase()
  const isProposalOnly = /would you like|do you want me|i can help|i can:|hãy cho tôi biết|bạn có muốn|tôi có thể/i.test(lower)
  const isEmpty = assistantReply.trim().length === 0

  if (isProposalOnly || isEmpty) {
    return {
      complete: false,
      shouldContinue: true,
      reason: language === 'vi' ? 'Phản hồi cuối vẫn dừng ở mức đề xuất hoặc chưa có nội dung.' : 'The latest reply is still only a proposal or is empty.',
      remainingWork: language === 'vi' ? 'Tiếp tục dùng agent hoặc tool để hoàn tất mục tiêu người dùng.' : 'Continue with the next focused agent or tool call until the target is complete.'
    }
  }

  return {
    complete: true,
    shouldContinue: false,
    reason: language === 'vi' ? 'Phản hồi cuối có vẻ đã thỏa mục tiêu hiện tại.' : 'The latest reply appears to satisfy the current target.'
  }
}

export interface AnalyticPlanResult {
  skipUpdate: boolean
  needsPlan: boolean
  shouldUpdatePlan: boolean
  shouldDropPlan: boolean
  topicChanged: boolean
  summary: string
  suggestedPlanTitle?: string
  targetCompletion: string
  autoModeNote: string
  noteMarkdown: string
}

export async function runAnalyticPlanAgent(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  workspacePath: string | null,
  userMessage: string,
  conversationSummary: string,
  currentPlanTitle: string | null,
  language = 'en'
): Promise<AnalyticPlanResult> {
  const existingNote = await readWorkspaceNote(workspacePath, ANALYTIC_PLAN_NOTE_PATH)
  const { result } = await runSubAgent('analytic_plan', {
    baseUrl,
    provider,
    model,
    workspacePath,
    userMessage,
    context: [
      `Conversation summary: ${conversationSummary || '(none)'}`,
      `Current plan: ${currentPlanTitle || '(none)'}`,
      `Existing analytic note:\n${existingNote || '(none)'}`
    ].join('\n\n'),
    language
  })

  try {
    const jsonMatch = result.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        skipUpdate: !!parsed.skip_update,
        needsPlan: !!parsed.needs_plan,
        shouldUpdatePlan: !!parsed.should_update_plan,
        shouldDropPlan: !!parsed.should_drop_plan,
        topicChanged: !!parsed.topic_changed,
        summary: String(parsed.summary || '').trim() || result,
        suggestedPlanTitle: String(parsed.suggested_plan_title || '').trim() || undefined,
        targetCompletion: String(parsed.target_completion || '').trim(),
        autoModeNote: String(parsed.auto_mode_note || '').trim(),
        noteMarkdown: String(parsed.note_markdown || '').trim() || existingNote
      }
    }
  } catch {
    // Fall through to defaults below.
  }

  return {
    skipUpdate: false,
    needsPlan: false,
    shouldUpdatePlan: false,
    shouldDropPlan: false,
    topicChanged: false,
    summary: result,
    targetCompletion: '',
    autoModeNote: '',
    noteMarkdown: existingNote
  }
}

export async function runCompactAgent(
  baseUrl: string,
  provider: 'ollama' | 'lmstudio',
  model: string,
  messages: { role: string; content: string }[],
  language = 'en'
): Promise<string> {
  const conversationText = messages
    .filter((message) => message.role !== 'system')
    .map((message) => `[${message.role}]: ${message.content.slice(0, 500)}`)
    .join('\n---\n')

  const { result } = await runSubAgent('compact', {
    baseUrl,
    provider,
    model,
    workspacePath: null,
    userMessage: `Summarise this conversation:\n\n${conversationText}`,
    language
  })

  return result
}