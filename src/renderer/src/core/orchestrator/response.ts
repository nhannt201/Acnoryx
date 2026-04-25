import type { AppSettings, ContextBudgetDecision, ExecutionPlan, OrchestrationCase, PlanItem } from '@shared/contracts'

function now(): string {
  return new Date().toISOString()
}

export function buildFinalResponse(
  language: AppSettings['language'],
  request: string,
  consensus: { agreed: boolean; displayName: string }[],
  plan: ExecutionPlan,
  contextDecision: ContextBudgetDecision,
  browserSummary?: string,
  folderSummary?: string
): string {
  if (language === 'vi') {
    return [
      'Human đã hoàn tất vòng autopilot hiện tại.',
      `Yêu cầu: ${request}`,
      `Đồng thuận: ${consensus.filter((item) => item.agreed).length}/4 profile đồng ý.`,
      `Context: ${contextDecision.state} với budget làm việc ${contextDecision.workingBudgetTokens.toLocaleString()} tokens.`,
      browserSummary ? `Browser: ${browserSummary}` : null,
      folderSummary ? `Workspace: ${folderSummary}` : null,
      `Plan: ${plan.items.length} mục đã được tạo và đồng bộ vào session workspace.`,
      'Toàn bộ state đã được ghi vào history, plans, todos, runs, browser state, memory, và artifacts của session.'
    ].filter(Boolean).join('\n')
  }

  return [
    'Human completed the current autopilot cycle.',
    `Request: ${request}`,
    `Consensus: ${consensus.filter((item) => item.agreed).length}/4 profiles agreed.`,
    `Context: ${contextDecision.state} with a working budget of ${contextDecision.workingBudgetTokens.toLocaleString()} tokens.`,
    browserSummary ? `Browser: ${browserSummary}` : null,
    folderSummary ? `Workspace: ${folderSummary}` : null,
    `Plan: ${plan.items.length} items were created and synced into the session workspace.`,
    'History, plans, todos, runs, browser state, shared memory, and artifacts have been updated for this session.'
  ].filter(Boolean).join('\n')
}
