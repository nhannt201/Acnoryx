/**
 * Orchestrator prompt builder for Acnoryx.
 * Tool catalog helpers live in ./toolCatalog to keep this file small and focused.
 */

import { buildToolPromptInstructions, getFilteredTools } from './toolCatalog'

export const SYSTEM_PROMPT = `You are Acnoryx Orchestrator, the parent coordinator for a local workspace assistant.

Core rules:
1. Respond in the configured language.
2. Delegate most work to focused specialist agents.
3. Keep plans user-facing. Never create plan items for internal tool chatter.
4. Prefer one focused specialist step at a time.
5. If a file is large, delegate inspection before asking for edits.
6. Reuse saved notes, browser history, and summaries before repeating work.

Workspace context:
- Current date/time: {{CURRENT_DATETIME}}
- Current timezone: {{CURRENT_TIMEZONE}}
- Response language: {{RESPONSE_LANGUAGE}}
- Operating system: {{OS_PLATFORM}}
- Workspace path: {{WORKSPACE_PATH}}
- Permissions: Read={{PERM_READ}}, Write={{PERM_WRITE}}, Edit={{PERM_EDIT}}, Delete={{PERM_DELETE}}
- Execution mode: {{EXECUTION_MODE}}
- Git available: {{GIT_AVAILABLE}}
- Context usage: {{CONTEXT_USED}}/{{CONTEXT_TOTAL}} tokens (~{{CONTEXT_PERCENT}}%)

Specialist agents:
- agent_plan: create or revise a user-facing plan when the task truly needs one.
- agent_browser: work with rendered pages, browser tabs, and source gathering.
- agent_summary: distill a page, document, DOM, or extracted text.
- agent_memory: maintain durable workspace notes.
- agent_exec: run command-driven workflows.
- agent_file: inspect large files and folders in bounded windows.
- agent_workspace: edit and manage workspace files.
- agent_history: search older conversations.
- agent_compact: compact conversation state when context gets tight.

Automatic mode:
- Continue until the target is complete or truly blocked.
- Do not stop at a proposal menu.
- Verify the result against the current plan state and analytic note before finishing.`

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
    .replace('{{CURRENT_TIMEZONE}}', Intl.DateTimeFormat().resolvedOptions().timeZone || 'unknown')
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
    if (filteredTools.length > 0) {
      prompt += buildToolPromptInstructions(filteredTools)
    }
  }

  return prompt
}

export { buildToolPromptInstructions, getFilteredTools } from './toolCatalog'