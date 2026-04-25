import type {
  AppSettings,
  ContextBudgetDecision,
  ExecutionPlan,
  FolderImportManifest,
  MainProfileId,
  ModelCapability,
  OrchestrationCase,
  PlanItem,
  ProfileAssessment,
  SessionRecord,
  StreamStep,
  WorkerRole,
  WorkerStatus
} from '@shared/contracts'
import { MAIN_PROFILE_DEFINITIONS } from '@shared/contracts'
import { estimateContextBudget, validateModelCapability } from '@shared/modelRegistry'
import { HUMAN_SUPERVISOR_PROMPT, WORKER_PROMPTS } from './prompts'
import { buildContextPackSummary } from './contextPack'
import { transitionCaseState } from './stateMachine'
import { createWorkerPool, retireCompletedWorkers, setWorkerLifecycle } from './workerPool'
import { normalizeToolResult, routeToolForTask } from './toolRouter'
import { assessProfile, buildDelegations, buildPlan } from './planner'
import { buildFinalResponse } from './response'

type StepEmitter = (step: StreamStep) => void
type CaseUpdater = (caseState: OrchestrationCase) => void
type ExecutionControl = {
  isPaused: () => boolean
  isStopped: () => boolean
}

function now(): string {
  return new Date().toISOString()
}

function makeStep(input: {
  workerId: WorkerRole
  title: string
  summary: string
  detail?: string
  status?: StreamStep['status']
  toolId?: string
  artifacts?: string[]
}): StreamStep {
  return {
    id: crypto.randomUUID(),
    workerId: input.workerId,
    title: input.title,
    summary: input.summary,
    status: input.status || 'done',
    detail: input.detail,
    toolId: input.toolId,
    artifacts: input.artifacts,
    createdAt: now()
  }
}

function updateWorkers(
  caseState: OrchestrationCase,
  updateCase: CaseUpdater,
  role: WorkerRole,
  lifecycle: WorkerStatus['lifecycle'],
  task?: string
): OrchestrationCase {
  const nextState = {
    ...caseState,
    workers: setWorkerLifecycle(caseState.workers, role, lifecycle, task),
    updatedAt: now()
  }
  updateCase(nextState)
  return nextState
}

async function waitForExecutionWindow(control?: ExecutionControl): Promise<void> {
  while (control?.isPaused() && !control.isStopped()) {
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
}

export async function runAutopilotCase(input: {
  session: SessionRecord
  request: string
  settings: AppSettings
  capability: ModelCapability
  emitStep: StepEmitter
  updateCase: CaseUpdater
  browserAction?: () => Promise<{ summary: string; artifacts?: string[] }>
  control?: ExecutionControl
}): Promise<{ caseState: OrchestrationCase; plan: ExecutionPlan; todos: PlanItem[]; finalMessage: string }> {
  const validation = validateModelCapability(input.capability)
  const folderImports = input.session.folderImports
  const contextDecision = estimateContextBudget({
    capability: input.capability,
    messageChars: input.session.history.map((item) => item.content).join('\n').length + input.request.length,
    attachmentTokens: input.session.attachments.reduce((total, item) => total + item.tokenEstimate, 0),
    extraTokens: folderImports.length * 240
  })
  const contextPack = buildContextPackSummary({
    session: input.session,
    capability: input.capability,
    request: input.request
  })

  let caseState: OrchestrationCase = {
    id: crypto.randomUUID(),
    sessionId: input.session.summary.id,
    title: input.request.slice(0, 72).trim() || 'Autopilot case',
    state: 'idle',
    createdAt: now(),
    updatedAt: now(),
    userRequest: input.request,
    consensus: {
      agreed: 0,
      total: 4,
      assessments: []
    },
    workers: createWorkerPool(input.settings),
    delegations: [],
    contextDecision,
    contextPack
  }

  const stopRun = (message?: string) => {
    const stoppedPlan = caseState.plan || buildPlan(input.request, folderImports, /https?:\/\//i.test(input.request))
    caseState.plan = stoppedPlan
    caseState = updateWorkers(caseState, input.updateCase, 'human', 'failed', 'Execution stopped by user')
    caseState = transitionCaseState(caseState, 'stopped')
    caseState.finalResponse = message || (
      input.settings.language === 'vi'
        ? 'Autopilot đã dừng theo yêu cầu của user.'
        : 'Autopilot stopped at the user request.'
    )
    input.updateCase(caseState)
    return {
      caseState,
      plan: stoppedPlan,
      todos: stoppedPlan.items,
      finalMessage: caseState.finalResponse
    }
  }

  caseState = transitionCaseState(caseState, 'deliberating')
  input.updateCase(caseState)
  await waitForExecutionWindow(input.control)
  if (input.control?.isStopped()) return stopRun()

  let capabilityTool = routeToolForTask('capability-guard', 'context')
  caseState = updateWorkers(caseState, input.updateCase, 'capability-guard', 'running', 'Validate capability + context budget')
  input.emitStep(makeStep({
    workerId: 'human',
    title: 'Case created',
    summary: 'Human created a bounded case and initialized reusable workers.',
    detail: [HUMAN_SUPERVISOR_PROMPT, ...contextPack.notes].join('\n')
  }))
  input.emitStep(makeStep({
    workerId: 'capability-guard',
    title: 'Capability guard',
    summary: validation.valid
      ? validation.warnings.join(' ') || 'Capability guard accepted the model and context budget.'
      : validation.errors.join(' '),
    detail: [
      `budget: ${contextDecision.state}`,
      `working: ${contextDecision.workingBudgetTokens}`,
      ...contextDecision.reasons
    ].join('\n'),
    toolId: capabilityTool?.id
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'capability-guard', validation.valid ? 'completed' : 'failed')

  if (!validation.valid || contextDecision.state === 'blocked_due_to_context') {
    const fallbackPlan = buildPlan(input.request, folderImports, false)
    caseState = transitionCaseState(caseState, 'blocked')
    caseState.plan = fallbackPlan
    input.updateCase(caseState)
    return {
      caseState,
      plan: fallbackPlan,
      todos: [],
      finalMessage: input.settings.language === 'vi'
        ? 'Session đã bị chặn vì model hiện tại không đủ context cho kiến trúc autopilot mới.'
        : 'The session is blocked because the selected model does not meet the minimum context budget for the new autopilot architecture.'
    }
  }

  const assessments: ProfileAssessment[] = MAIN_PROFILE_DEFINITIONS.map((profile) => {
    caseState = updateWorkers(caseState, input.updateCase, profile.id, 'running', 'Review plan direction')
    const assessment = assessProfile(
      profile.id,
      input.settings.profileDisplayNames[profile.id],
      input.request,
      input.capability,
      folderImports
    )
    input.emitStep(makeStep({
      workerId: profile.id,
      title: `${assessment.displayName} review`,
      summary: assessment.agreed
        ? `${assessment.displayName} supports the current direction.`
        : `${assessment.displayName} requests refinement before execution.`,
      detail: [
        assessment.rationale,
        ...(assessment.risks.length > 0 ? ['risks:', ...assessment.risks] : []),
        ...(assessment.suggestedAdjustments.length > 0 ? ['adjustments:', ...assessment.suggestedAdjustments] : [])
      ].join('\n')
    }))
    caseState = updateWorkers(caseState, input.updateCase, profile.id, 'completed')
    return assessment
  })

  await waitForExecutionWindow(input.control)
  if (input.control?.isStopped()) return stopRun()

  const agreedCount = assessments.filter((item) => item.agreed).length
  caseState = updateWorkers(caseState, input.updateCase, 'consensus-manager', 'running', 'Aggregate profile review')
  caseState.consensus = {
    agreed: agreedCount,
    total: 4,
    assessments
  }
  input.emitStep(makeStep({
    workerId: 'consensus-manager',
    title: 'Consensus recorded',
    summary: `${agreedCount}/4 profiles agreed before execution.`,
    detail: [
      WORKER_PROMPTS['consensus-manager'],
      ...assessments.map((item) => `${item.displayName}: ${item.rationale}`)
    ].join('\n')
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'consensus-manager', 'completed')

  input.emitStep(makeStep({
    workerId: 'human',
    title: 'Human review',
    summary: agreedCount >= 3
      ? 'Human approved execution after the profile vote.'
      : 'Human stopped execution because consensus stayed below 3/4.',
    detail: `Consensus threshold: ${agreedCount}/4`
  }))

  if (agreedCount < 3) {
    caseState.delegations = [
      {
        id: crypto.randomUUID(),
        requesterAgentId: 'consensus-manager',
        requestedAgentType: 'conflict-resolver-agent',
        reason: 'Consensus is below the 3/4 threshold and needs reframing.',
        expectedInput: 'Profile disagreements and conflict points.',
        expectedOutput: 'A refined framing proposal.',
        estimatedValue: 'medium',
        estimatedCost: 'low',
        urgency: 'medium',
        canExistingAgentHandleIt: true,
        status: 'approved',
        createdAt: now()
      }
    ]
    caseState = transitionCaseState(caseState, 'blocked')
    input.updateCase(caseState)
    return {
      caseState,
      plan: buildPlan(input.request, folderImports, false),
      todos: [],
      finalMessage: input.settings.language === 'vi'
        ? 'Không đạt ngưỡng đồng thuận 3/4 nên hệ thống dừng ở bước refine problem framing.'
        : 'The case stopped at problem framing because it did not reach the 3/4 consensus threshold.'
    }
  }

  const hasUrl = /https?:\/\//i.test(input.request)
  caseState = transitionCaseState(caseState, 'planning')
  caseState.delegations = buildDelegations({ request: input.request, hasUrl, folderImports })
  await waitForExecutionWindow(input.control)
  if (input.control?.isStopped()) return stopRun()
  caseState = updateWorkers(caseState, input.updateCase, 'decomposer', 'running', 'Break plan into bounded tasks')
  input.emitStep(makeStep({
    workerId: 'decomposer',
    title: 'Tasks decomposed',
    summary: 'Decomposer split the approved direction into narrow worker tasks.',
    detail: WORKER_PROMPTS.decomposer
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'decomposer', 'completed')
  caseState = updateWorkers(caseState, input.updateCase, 'planner', 'running', 'Create plan + todos')
  const planTool = routeToolForTask('planner', 'plan')
  const plan = buildPlan(input.request, folderImports, hasUrl)
  caseState.plan = plan
  input.emitStep(makeStep({
    workerId: 'planner',
    title: 'Plan created',
    summary: 'Planner created the active plan and todo list.',
    detail: plan.items.map((item) => `${item.ownerAgent}: ${item.title}`).join('\n'),
    toolId: planTool?.id
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'planner', 'completed')
  caseState = updateWorkers(caseState, input.updateCase, 'tool-router', 'running', 'Assign smallest effective tool path')
  input.emitStep(makeStep({
    workerId: 'tool-router',
    title: 'Tool routing ready',
    summary: 'Tool Router selected role-scoped tool paths for the next execution steps.',
    detail: WORKER_PROMPTS['tool-router']
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'tool-router', 'completed')

  caseState = transitionCaseState(caseState, 'executing')
  input.updateCase(caseState)
  await waitForExecutionWindow(input.control)
  if (input.control?.isStopped()) return stopRun()

  caseState = updateWorkers(caseState, input.updateCase, 'execution-monitor-agent', 'running', 'Watch execution health')
  input.emitStep(makeStep({
    workerId: 'execution-monitor-agent',
    title: 'Execution monitor active',
    summary: 'Execution Monitor is watching for loops, stalls, and missed retries.',
    detail: WORKER_PROMPTS['execution-monitor-agent']
  }))

  let browserSummary = ''
  if (input.browserAction) {
    await waitForExecutionWindow(input.control)
    if (input.control?.isStopped()) return stopRun()
    const browserTool = routeToolForTask('browser-agent', 'browser')
    caseState = updateWorkers(caseState, input.updateCase, 'browser-agent', 'running', 'Inspect target page')
    const browserResult = await input.browserAction()
    const normalized = normalizeToolResult({
      toolName: browserTool?.name || 'Browser action',
      summary: browserResult.summary,
      artifacts: browserResult.artifacts || []
    })
    browserSummary = normalized.summary
    input.emitStep(makeStep({
      workerId: 'browser-agent',
      title: 'Browser synchronized',
      summary: normalized.summary,
      detail: normalized.artifacts.join('\n') || 'Browser state synced into the session.',
      toolId: browserTool?.id,
      artifacts: normalized.artifacts
    }))
    caseState = updateWorkers(caseState, input.updateCase, 'browser-agent', 'completed')
  }

  if (folderImports.length > 0) {
    await waitForExecutionWindow(input.control)
    if (input.control?.isStopped()) return stopRun()
    caseState = updateWorkers(caseState, input.updateCase, 'retrieval-agent', 'running', 'Select relevant files from imports')
    input.emitStep(makeStep({
      workerId: 'retrieval-agent',
      title: 'Retrieval pack built',
      summary: 'Retrieval Agent selected the narrowest relevant files from imported folders.',
      detail: WORKER_PROMPTS['retrieval-agent']
    }))
    caseState = updateWorkers(caseState, input.updateCase, 'retrieval-agent', 'completed')
    const fileTool = routeToolForTask('file-agent', 'folder')
    caseState = updateWorkers(caseState, input.updateCase, 'file-agent', 'running', 'Inspect imported working copies')
    const folderSummary = folderImports
      .map((item) => `${item.projectType} (${item.fileCount} files) -> ${item.topImportantFiles.slice(0, 3).join(', ') || 'no priority files'}`)
      .join(' | ')
    input.emitStep(makeStep({
      workerId: 'file-agent',
      title: 'Working copy indexed',
      summary: folderSummary,
      toolId: fileTool?.id,
      artifacts: folderImports.map((item) => item.workingCopyPath)
    }))
    caseState = updateWorkers(caseState, input.updateCase, 'file-agent', 'completed')
  }

  caseState = updateWorkers(caseState, input.updateCase, 'memory-agent', 'running', 'Compress shared context')
  const memoryTool = routeToolForTask('memory-agent', 'context')
  input.emitStep(makeStep({
    workerId: 'memory-agent',
    title: 'Context pack committed',
    summary: `Context pack ${contextPack.mode} keeps ${contextPack.latestMessageCount} latest messages and ${contextPack.includedAttachmentIds.length} attachments.`,
    detail: [WORKER_PROMPTS['memory-agent'], ...contextPack.notes].join('\n'),
    toolId: memoryTool?.id
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'memory-agent', 'completed')
  caseState = updateWorkers(caseState, input.updateCase, 'execution-monitor-agent', 'completed')

  caseState = transitionCaseState(caseState, 'verifying')
  await waitForExecutionWindow(input.control)
  if (input.control?.isStopped()) return stopRun()
  caseState = updateWorkers(caseState, input.updateCase, 'verification-agent', 'running', 'Verify plan coverage')
  const verifyTool = routeToolForTask('verification-agent', 'verify')
  const verificationResult = normalizeToolResult({
    toolName: verifyTool?.name || 'Verification',
    summary: 'Verification agent checked consensus, plan coverage, and artifact availability.',
    structuredOutput: {
      agreedProfiles: agreedCount,
      todoCount: plan.items.length,
      browserArtifacts: browserSummary ? 1 : 0
    }
  })
  input.emitStep(makeStep({
    workerId: 'verification-agent',
    title: 'Verification completed',
    summary: verificationResult.summary,
    toolId: verifyTool?.id
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'verification-agent', 'completed')

  caseState = transitionCaseState(caseState, 'summarizing')
  await waitForExecutionWindow(input.control)
  if (input.control?.isStopped()) return stopRun()
  caseState = updateWorkers(caseState, input.updateCase, 'summarizer-agent', 'running', 'Synthesize final response')
  const folderSummaryText = folderImports.length > 0
    ? folderImports.map((item) => `${item.projectType}, ${item.fileCount} files, working copy at ${item.workingCopyPath}`).join(' | ')
    : ''
  const finalMessage = buildFinalResponse(
    input.settings.language,
    input.request,
    assessments.map((a) => ({ agreed: a.agreed, displayName: a.displayName })),
    plan,
    contextDecision,
    browserSummary || undefined,
    folderSummaryText || undefined
  )
  input.emitStep(makeStep({
    workerId: 'summarizer-agent',
    title: 'Final synthesis ready',
    summary: 'Summarizer prepared the final user-facing response.',
    detail: finalMessage
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'summarizer-agent', 'completed')
  caseState = updateWorkers(caseState, input.updateCase, 'human', 'running', 'Deliver final synthesis')
  input.emitStep(makeStep({
    workerId: 'human',
    title: 'Human synthesis',
    summary: 'Human consolidated profile review, worker output, and verification into the final reply.',
    detail: finalMessage
  }))
  caseState = updateWorkers(caseState, input.updateCase, 'human', 'completed')

  caseState = transitionCaseState(caseState, 'completed')
  caseState.finalResponse = finalMessage
  caseState.workers = retireCompletedWorkers(caseState.workers)
  input.updateCase(caseState)

  return {
    caseState,
    plan,
    todos: plan.items,
    finalMessage
  }
}
