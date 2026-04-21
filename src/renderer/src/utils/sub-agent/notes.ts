export const AGENT_NOTES_DIR = 'agents'
export const ANALYTIC_PLAN_NOTE_PATH = `${AGENT_NOTES_DIR}/analytic-plan.md`

export async function readWorkspaceNote(workspacePath: string | null, relativePath: string): Promise<string> {
  if (!workspacePath) return ''
  try {
    return await window.api.tools.readFile(workspacePath, relativePath)
  } catch {
    return ''
  }
}

export async function writeWorkspaceNote(workspacePath: string | null, relativePath: string, content: string): Promise<void> {
  if (!workspacePath) return

  const normalized = relativePath.replace(/\\/g, '/')
  const lastSlash = normalized.lastIndexOf('/')
  const dir = lastSlash >= 0 ? normalized.slice(0, lastSlash) : ''

  if (dir) {
    await window.api.tools.createDirectory(workspacePath, dir)
  }

  await window.api.tools.writeFile(workspacePath, normalized, content)
}