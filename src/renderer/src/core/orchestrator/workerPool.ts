import type { AppSettings, WorkerLifecycle, WorkerRole, WorkerStatus } from '@shared/contracts'
import { TOOL_ACCESS_BY_ROLE } from '@shared/tooling'
import { MAIN_PROFILE_DEFINITIONS } from '@shared/contracts'

function now(): string {
  return new Date().toISOString()
}

function worker(role: WorkerRole, label: string, lifecycle: WorkerLifecycle = 'idle'): WorkerStatus {
  return {
    id: role,
    label,
    lifecycle,
    toolScope: TOOL_ACCESS_BY_ROLE[role] || [],
    updatedAt: now()
  }
}

export function createWorkerPool(settings: AppSettings): WorkerStatus[] {
  return [
    worker('human', 'Human', 'running'),
    ...MAIN_PROFILE_DEFINITIONS.map((profile) =>
      worker(profile.id, settings.profileDisplayNames[profile.id], 'idle')
    ),
    worker('consensus-manager', 'Consensus Manager'),
    worker('capability-guard', 'Capability Guard'),
    worker('planner', 'Planner'),
    worker('decomposer', 'Decomposer'),
    worker('tool-router', 'Tool Router'),
    worker('browser-agent', 'Browser Agent'),
    worker('file-agent', 'File Agent'),
    worker('verification-agent', 'Verification Agent'),
    worker('summarizer-agent', 'Summarizer Agent'),
    worker('memory-agent', 'Memory Agent'),
    worker('retrieval-agent', 'Retrieval Agent'),
    worker('execution-monitor-agent', 'Execution Monitor'),
    worker('conflict-resolver-agent', 'Conflict Resolver')
  ]
}

export function setWorkerLifecycle(
  workers: WorkerStatus[],
  role: WorkerRole,
  lifecycle: WorkerLifecycle,
  currentTask?: string
): WorkerStatus[] {
  return workers.map((entry) =>
    entry.id === role
      ? {
          ...entry,
          lifecycle,
          currentTask,
          updatedAt: now()
        }
      : entry
  )
}

export function retireCompletedWorkers(workers: WorkerStatus[]): WorkerStatus[] {
  return workers.map((entry) =>
    entry.lifecycle === 'completed'
      ? { ...entry, lifecycle: 'retired', updatedAt: now() }
      : entry
  )
}
