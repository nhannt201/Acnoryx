import type { ToolMetadata, WorkerRole } from './contracts'

export const TOOL_REGISTRY: ToolMetadata[] = [
  {
    id: 'create_session_root',
    name: 'Create Session Root',
    layer: 'orchestration',
    description: 'Create a session workspace with the Acnoryx filesystem layout.',
    inputSchema: { sessionId: 'string', settingsSnapshot: 'object' },
    outputSchema: { rootPath: 'string' },
    permissions: ['session:write'],
    safeDefaultMode: true,
    uiIcon: 'folder-plus'
  },
  {
    id: 'import_folder_attachment',
    name: 'Import Folder',
    layer: 'composite',
    description: 'Scan a folder, build manifests, create a working copy, and index the tree.',
    inputSchema: { folderPath: 'string', sessionId: 'string' },
    outputSchema: { importId: 'string', projectType: 'string', fileCount: 'number' },
    permissions: ['imports:write'],
    safeDefaultMode: true,
    uiIcon: 'folder-tree'
  },
  {
    id: 'browser_open_tab',
    name: 'Open Browser Tab',
    layer: 'primitive',
    description: 'Create or reuse a Playwright tab and mirror it into the app browser panel.',
    inputSchema: { url: 'string', sessionId: 'string' },
    outputSchema: { tabId: 'string', url: 'string', title: 'string' },
    permissions: ['browser:open'],
    safeDefaultMode: true,
    uiIcon: 'globe'
  },
  {
    id: 'browser_pick_element',
    name: 'Pick Element',
    layer: 'primitive',
    description: 'Capture rich metadata for a hovered element in the visible browser panel.',
    inputSchema: { sessionId: 'string', tabId: 'string' },
    outputSchema: { selector: 'string', tagName: 'string', screenshotPath: 'string?' },
    permissions: ['browser:inspect'],
    safeDefaultMode: true,
    uiIcon: 'mouse-pointer-click'
  },
  {
    id: 'terminal_run_command',
    name: 'Run Terminal Command',
    layer: 'primitive',
    description: 'Run a command in a bounded terminal session tied to a working copy.',
    inputSchema: { command: 'string', cwd: 'string' },
    outputSchema: { exitCode: 'number', outputPath: 'string?' },
    permissions: ['terminal:execute'],
    safeDefaultMode: false,
    uiIcon: 'terminal'
  },
  {
    id: 'create_plan',
    name: 'Create Plan',
    layer: 'orchestration',
    description: 'Generate a normalized execution plan.',
    inputSchema: { title: 'string', summary: 'string', items: 'array' },
    outputSchema: { planId: 'string' },
    permissions: ['plans:write'],
    safeDefaultMode: true,
    uiIcon: 'list-todo'
  },
  {
    id: 'build_agent_context_pack',
    name: 'Build Context Pack',
    layer: 'composite',
    description: 'Pack the minimal session context for a specific worker role.',
    inputSchema: { workerId: 'string', sessionId: 'string' },
    outputSchema: { state: 'string', tokenEstimate: 'number' },
    permissions: ['context:read'],
    safeDefaultMode: true,
    uiIcon: 'package-open'
  },
  {
    id: 'verify_final_response',
    name: 'Verify Final Response',
    layer: 'orchestration',
    description: 'Check the synthesized response against the plan, todos, and known artifacts.',
    inputSchema: { sessionId: 'string', caseId: 'string' },
    outputSchema: { verified: 'boolean', notes: 'array' },
    permissions: ['verification:read'],
    safeDefaultMode: true,
    uiIcon: 'shield-check'
  }
]

export const TOOL_ACCESS_BY_ROLE: Record<WorkerRole, string[]> = {
  human: ['create_plan', 'build_agent_context_pack', 'verify_final_response'],
  'profile-1': ['build_agent_context_pack'],
  'profile-2': ['build_agent_context_pack'],
  'profile-3': ['build_agent_context_pack'],
  'profile-4': ['build_agent_context_pack'],
  'consensus-manager': ['build_agent_context_pack'],
  'capability-guard': ['build_agent_context_pack'],
  planner: ['create_plan', 'build_agent_context_pack'],
  decomposer: ['create_plan', 'build_agent_context_pack'],
  'tool-router': ['build_agent_context_pack'],
  'browser-agent': ['browser_open_tab', 'browser_pick_element'],
  'file-agent': ['import_folder_attachment', 'build_agent_context_pack'],
  'code-agent': ['build_agent_context_pack', 'terminal_run_command'],
  'verification-agent': ['verify_final_response', 'build_agent_context_pack'],
  'summarizer-agent': ['build_agent_context_pack'],
  'memory-agent': ['build_agent_context_pack'],
  'attachment-intake-agent': ['import_folder_attachment', 'build_agent_context_pack'],
  'preprocessing-agent': ['build_agent_context_pack'],
  'indexing-agent': ['build_agent_context_pack'],
  'retrieval-agent': ['build_agent_context_pack'],
  'workspace-sync-agent': ['build_agent_context_pack'],
  'patch-planning-agent': ['build_agent_context_pack'],
  'execution-monitor-agent': ['build_agent_context_pack'],
  'failure-analysis-agent': ['build_agent_context_pack'],
  'prompt-compression-agent': ['build_agent_context_pack'],
  'schema-enforcer-agent': ['build_agent_context_pack'],
  'step-normalizer-agent': ['build_agent_context_pack'],
  'evidence-collector-agent': ['build_agent_context_pack'],
  'conflict-resolver-agent': ['build_agent_context_pack']
}
