/**
 * Tool executor barrel — re-exports all tool groups and the unified executor.
 */
export { FILE_TOOLS } from './fileTools'
export { TERMINAL_TOOLS } from './terminalTools'
export { GIT_TOOLS } from './gitTools'
export { MEMORY_TOOLS } from './memoryTools'
export { BROWSER_TOOLS } from './browserTools'
export { PLAN_TOOLS } from './planTools'
export { AGENT_TOOLS } from './agentTools'
export { WEB_TOOLS } from './webTools'

import type { ToolCall, ToolResult } from '@/types'
import { FILE_TOOLS } from './fileTools'
import { TERMINAL_TOOLS } from './terminalTools'
import { GIT_TOOLS } from './gitTools'
import { MEMORY_TOOLS } from './memoryTools'
import { BROWSER_TOOLS } from './browserTools'
import { PLAN_TOOLS } from './planTools'
import { AGENT_TOOLS } from './agentTools'
import { WEB_TOOLS } from './webTools'

/** Combined registry of all tool executors */
const ALL_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  ...FILE_TOOLS,
  ...TERMINAL_TOOLS,
  ...GIT_TOOLS,
  ...MEMORY_TOOLS,
  ...BROWSER_TOOLS,
  ...PLAN_TOOLS,
  ...AGENT_TOOLS,
  ...WEB_TOOLS
}

export { ALL_TOOLS }
