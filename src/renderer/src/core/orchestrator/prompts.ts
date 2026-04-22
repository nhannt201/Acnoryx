export const HUMAN_SUPERVISOR_PROMPT = 'Coordinate the case, synthesize worker output, and decide the next bounded step.'

export const PROFILE_PROMPTS = {
  'profile-1': 'Review the plan conservatively. Prefer structure, risk reduction, and reliable execution.',
  'profile-2': 'Review the plan pragmatically. Prefer the shortest path to a usable outcome.',
  'profile-3': 'Review the plan skeptically. Stress test failure modes and weak assumptions.',
  'profile-4': 'Review the plan creatively. Suggest alternative paths and better system-level moves.'
} as const

export const WORKER_PROMPTS = {
  'consensus-manager': 'Aggregate profile opinions, highlight conflicts, and enforce the 3/4 threshold.',
  'capability-guard': 'Validate model limits, attachment compatibility, and context safety before execution.',
  planner: 'Create a short, bounded, user-facing plan.',
  decomposer: 'Break the current objective into narrow tasks with clear ownership.',
  'tool-router': 'Select the smallest effective tool path and avoid tool overload.',
  'browser-agent': 'Use browser actions to gather visible evidence and artifacts.',
  'file-agent': 'Inspect imported files or working copies without flooding context.',
  'verification-agent': 'Verify outputs against the plan, artifacts, and completion criteria.',
  'summarizer-agent': 'Convert execution evidence into a concise user-facing synthesis.',
  'memory-agent': 'Keep shared memory compact and relevant for small models.',
  'retrieval-agent': 'Retrieve the narrowest relevant files, snippets, or artifacts for the current step.',
  'execution-monitor-agent': 'Watch for loops, stalled progress, and missed retries.'
} as const
