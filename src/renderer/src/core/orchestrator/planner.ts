import type {
  DelegationRequest,
  ExecutionPlan,
  FolderImportManifest,
  MainProfileId,
  ModelCapability,
  PlanItem,
  ProfileAssessment
} from '@shared/contracts'
import { MAIN_PROFILE_DEFINITIONS } from '@shared/contracts'
import { PROFILE_PROMPTS } from './prompts'

function now(): string {
  return new Date().toISOString()
}

export function assessProfile(
  profileId: MainProfileId,
  profileLabel: string,
  request: string,
  capability: ModelCapability,
  folderImports: FolderImportManifest[]
): ProfileAssessment {
  const hasUrl = /https?:\/\//i.test(request)
  const hasCodeImport = folderImports.some((item) => item.projectType === 'code_project')
  const longRequest = request.trim().split(/\s+/).length > 35
  const smallModelPenalty = capability.status === 'limited' ? 0.08 : 0

  const scoreBase = profileId === 'profile-1'
    ? 0.88
    : profileId === 'profile-2'
      ? 0.91
      : profileId === 'profile-3'
        ? 0.76
        : 0.84

  const confidence = Math.max(
    0.51,
    Math.min(0.97, scoreBase + (hasUrl ? 0.04 : 0) + (hasCodeImport ? 0.03 : 0) - (longRequest ? 0.02 : 0) - smallModelPenalty)
  )
  const agreed = profileId === 'profile-3' ? confidence >= 0.8 : confidence >= 0.7
  const rationale = `${PROFILE_PROMPTS[profileId]} Confidence ${Math.round(confidence * 100)}%.`
  const risks: string[] = []
  const suggestedAdjustments: string[] = []

  if (capability.status === 'limited') {
    risks.push('Keep context packs short and rely on shared memory instead of broad history.')
    suggestedAdjustments.push('Increase decomposition and verification cadence.')
  }
  if (hasCodeImport) {
    suggestedAdjustments.push('Inspect the imported working copy before changing files.')
  }
  if (hasUrl) {
    suggestedAdjustments.push('Capture browser artifacts after the first page check.')
  }
  if (profileId === 'profile-3') {
    risks.push('Watch for plan drift or false completion claims.')
  }

  return {
    profileId,
    displayName: profileLabel,
    agreed,
    confidence,
    rationale,
    risks,
    suggestedAdjustments
  }
}

export function buildPlan(request: string, folderImports: FolderImportManifest[], hasUrl: boolean): ExecutionPlan {
  const items: PlanItem[] = [
    {
      id: crypto.randomUUID(),
      title: 'Validate capability and context budget',
      purpose: 'Confirm the selected model can run safely in autopilot mode.',
      ownerAgent: 'capability-guard',
      status: 'done',
      dependsOn: [],
      outputLinks: [],
      lastUpdate: now()
    },
    {
      id: crypto.randomUUID(),
      title: 'Review consensus and task framing',
      purpose: 'Record the 4-profile decision and confirm execution is bounded.',
      ownerAgent: 'consensus-manager',
      status: 'done',
      dependsOn: [],
      outputLinks: [],
      lastUpdate: now()
    },
    {
      id: crypto.randomUUID(),
      title: 'Create the active plan and todo set',
      purpose: 'Normalize execution into narrow tasks with reusable worker roles.',
      ownerAgent: 'planner',
      status: 'done',
      dependsOn: [],
      outputLinks: [],
      lastUpdate: now()
    }
  ]

  if (folderImports.length > 0) {
    items.push({
      id: crypto.randomUUID(),
      title: 'Inspect imported folder working copy',
      purpose: 'Retrieve only the relevant files from the imported tree.',
      ownerAgent: 'file-agent',
      status: 'done',
      dependsOn: [],
      outputLinks: folderImports.map((item) => item.workingCopyPath),
      lastUpdate: now()
    })
  }

  if (hasUrl) {
    items.push({
      id: crypto.randomUUID(),
      title: 'Open and inspect the target page',
      purpose: 'Mirror browser navigation and capture evidence in-session.',
      ownerAgent: 'browser-agent',
      status: 'done',
      dependsOn: [],
      outputLinks: [],
      lastUpdate: now()
    })
  }

  items.push(
    {
      id: crypto.randomUUID(),
      title: 'Verify plan coverage and artifacts',
      purpose: 'Check that the outcome is aligned with the active plan.',
      ownerAgent: 'verification-agent',
      status: 'done',
      dependsOn: [],
      outputLinks: [],
      lastUpdate: now()
    },
    {
      id: crypto.randomUUID(),
      title: 'Summarize the result for the user',
      purpose: 'Return a compact response in the configured language.',
      ownerAgent: 'summarizer-agent',
      status: 'done',
      dependsOn: [],
      outputLinks: [],
      lastUpdate: now()
    }
  )

  return {
    id: crypto.randomUUID(),
    title: request.slice(0, 72).trim() || 'Autopilot case',
    summary: 'Small-model-first execution plan with bounded delegation, reusable workers, and verification.',
    revision: 1,
    createdAt: now(),
    updatedAt: now(),
    items
  }
}

export function buildDelegations(input: {
  request: string
  hasUrl: boolean
  folderImports: FolderImportManifest[]
}): DelegationRequest[] {
  const base: DelegationRequest[] = [
    {
      id: crypto.randomUUID(),
      requesterAgentId: 'human',
      requestedAgentType: 'planner',
      reason: 'Convert the approved direction into a bounded plan and todo set.',
      expectedInput: 'Consensus-approved case framing and context pack summary.',
      expectedOutput: 'Normalized plan and todo list.',
      estimatedValue: 'high',
      estimatedCost: 'low',
      urgency: 'high',
      canExistingAgentHandleIt: true,
      status: 'approved',
      createdAt: now()
    },
    {
      id: crypto.randomUUID(),
      requesterAgentId: 'human',
      requestedAgentType: 'verification-agent',
      reason: 'Verify the outcome against the plan and available evidence before synthesis.',
      expectedInput: 'Current plan, artifacts, and worker outputs.',
      expectedOutput: 'Verification report with pass/fail notes.',
      estimatedValue: 'high',
      estimatedCost: 'low',
      urgency: 'medium',
      canExistingAgentHandleIt: true,
      status: 'approved',
      createdAt: now()
    }
  ]

  if (input.hasUrl) {
    base.push({
      id: crypto.randomUUID(),
      requesterAgentId: 'human',
      requestedAgentType: 'browser-agent',
      reason: 'The task references a URL and needs live browser evidence.',
      expectedInput: 'Target URL and current session browser state.',
      expectedOutput: 'Browser summary plus artifacts.',
      estimatedValue: 'high',
      estimatedCost: 'medium',
      urgency: 'high',
      canExistingAgentHandleIt: true,
      status: 'approved',
      createdAt: now()
    })
  }

  if (input.folderImports.length > 0) {
    base.push({
      id: crypto.randomUUID(),
      requesterAgentId: 'human',
      requestedAgentType: 'file-agent',
      reason: 'The session has imported folders and needs targeted retrieval.',
      expectedInput: 'Folder manifests and working copy metadata.',
      expectedOutput: 'Relevant file summary without flooding context.',
      estimatedValue: 'medium',
      estimatedCost: 'low',
      urgency: 'medium',
      canExistingAgentHandleIt: true,
      status: 'approved',
      createdAt: now()
    })
  }

  return base
}
