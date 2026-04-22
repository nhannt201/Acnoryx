import type { CaseState, OrchestrationCase } from '@shared/contracts'

const TRANSITIONS: Record<CaseState, CaseState[]> = {
  idle: ['deliberating', 'stopped'],
  deliberating: ['planning', 'blocked', 'stopped'],
  planning: ['executing', 'blocked', 'stopped'],
  executing: ['verifying', 'blocked', 'stopped'],
  verifying: ['summarizing', 'blocked', 'stopped'],
  summarizing: ['completed', 'blocked', 'stopped'],
  blocked: ['planning', 'stopped'],
  stopped: ['planning', 'completed'],
  completed: []
}

function now(): string {
  return new Date().toISOString()
}

export function transitionCaseState(caseState: OrchestrationCase, nextState: CaseState): OrchestrationCase {
  const allowed = TRANSITIONS[caseState.state] || []
  if (caseState.state !== nextState && !allowed.includes(nextState)) {
    throw new Error(`Invalid case transition: ${caseState.state} -> ${nextState}`)
  }

  return {
    ...caseState,
    state: nextState,
    updatedAt: now()
  }
}
