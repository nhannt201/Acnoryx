/**
 * IPC handlers for agent tool execution in the main process.
 * Handles file operations, terminal commands, git, browser, memory, and workspace management.
 */
import { ipcMain } from 'electron'
import { join, resolve, relative, isAbsolute, basename, dirname, extname } from 'path'
import { readFile, writeFile, rm, readdir, stat, mkdir, cp, copyFile, rename, access } from 'fs/promises'
import { existsSync, constants as fsConstants } from 'fs'
import { exec } from 'child_process'
import { promisify } from 'util'
import { createHash } from 'crypto'

const execAsync = promisify(exec)

/**
 * Resolve a path safely within workspace boundaries.
 * Prevents path traversal attacks.
 */
function safePath(workspace: string | null, filePath: string): string {
  if (!workspace) throw new Error('No workspace selected')
  const base = resolve(workspace)
  const target = isAbsolute(filePath) ? resolve(filePath) : resolve(base, filePath)
  const rel = relative(base, target)
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error('Path traversal not allowed: path is outside workspace')
  }
  return target
}

/**
 * Run a git command within the workspace.
 */
async function gitExec(workspace: string, args: string): Promise<string> {
  const { stdout, stderr } = await execAsync(`git ${args}`, {
    cwd: workspace,
    timeout: 15000,
    maxBuffer: 512 * 1024
  })
  return (stdout + stderr).trim()
}

function slugifyMemoryKey(key: string): string {
  const slug = key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'memory-entry'
}

async function ensureAcnoryxPaths(workspace: string): Promise<{ acnoryxDir: string; memoryDir: string; memoryIndexFile: string }> {
  const legacyDir = join(workspace, '.acnoryx')
  const acnoryxDir = workspace
  const memoryDir = join(workspace, 'memory')

  if (existsSync(legacyDir)) {
    const migratableEntries = ['research', 'web-summaries', 'memory', 'attachments', 'file-history', 'browser-data', 'MEMORY.md', 'browser-history.json']
    for (const entry of migratableEntries) {
      const sourcePath = join(legacyDir, entry)
      const targetPath = join(workspace, entry)
      if (!existsSync(sourcePath)) continue
      if (!existsSync(targetPath)) {
        await rename(sourcePath, targetPath)
        continue
      }
      const sourceStat = await stat(sourcePath)
      const targetStat = await stat(targetPath)
      if (sourceStat.isDirectory() && targetStat.isDirectory()) {
        await cp(sourcePath, targetPath, { recursive: true, force: false, errorOnExist: false })
      }
      await rm(sourcePath, { recursive: true, force: true })
    }
    await rm(legacyDir, { recursive: true, force: true })
  }

  await mkdir(memoryDir, { recursive: true })
  await mkdir(join(workspace, 'research'), { recursive: true })
  await mkdir(join(workspace, 'web-summaries'), { recursive: true })
  await mkdir(join(workspace, 'attachments'), { recursive: true })
  await mkdir(join(workspace, 'file-history'), { recursive: true })
  await mkdir(join(workspace, 'browser-data'), { recursive: true })

  const memoryIndexFile = join(acnoryxDir, 'MEMORY.md')
  if (!existsSync(memoryIndexFile)) {
    await writeFile(memoryIndexFile, '# MEMORY\n\nPersistent workspace memory index.\n\n## Entries\n', 'utf-8')
  }
  const browserHistoryFile = join(acnoryxDir, 'browser-history.json')
  if (!existsSync(browserHistoryFile)) {
    await writeFile(browserHistoryFile, '[]', 'utf-8')
  }

  return {
    acnoryxDir,
    memoryDir,
    memoryIndexFile
  }
}

function sanitizeHistorySegment(value: string): string {
  const normalized = value.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '-')
  return normalized.replace(/_+/g, '_').replace(/-+/g, '-').slice(0, 80) || 'file'
}

function summarizeTextChunk(text: string): string {
  const lines = text.split(/\r?\n/)
  const nonEmpty = lines.filter((line) => line.trim().length > 0)
  const previewLines = nonEmpty.slice(0, 5).map((line) => line.trim().slice(0, 160))
  return previewLines.join('\n')
}

async function saveFileSnapshot(workspace: string, path: string, content: string, reason?: string): Promise<string> {
  const { acnoryxDir } = await ensureAcnoryxPaths(workspace)
  const historyDir = join(acnoryxDir, 'file-history', sanitizeHistorySegment(path))
  await mkdir(historyDir, { recursive: true })
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const snapshotName = `${timestamp}.json`
  const snapshotPath = join(historyDir, snapshotName)
  const payload = {
    path,
    reason: reason || 'auto snapshot',
    timestamp: new Date().toISOString(),
    content
  }
  await writeFile(snapshotPath, JSON.stringify(payload, null, 2), 'utf-8')
  return relative(workspace, snapshotPath).replace(/\\/g, '/')
}

async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf-8')
  } catch {
    return null
  }
}

async function upsertMemoryIndex(memoryIndexFile: string, key: string, topicPath: string, preview?: string): Promise<void> {
  const header = '# MEMORY\n\nPersistent workspace memory index.\n\n## Entries\n'
  const current = (await readTextIfExists(memoryIndexFile)) || header
  const normalizedPreview = preview?.replace(/\s+/g, ' ').trim().slice(0, 120)
  const nextLine = `- ${key} -> ${topicPath}${normalizedPreview ? ` :: ${normalizedPreview}` : ''}`
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const matcher = new RegExp(`^- ${escapedKey} -> .*?$`, 'm')
  const updated = matcher.test(current)
    ? current.replace(matcher, nextLine)
    : `${current.trimEnd()}\n${nextLine}\n`
  await writeFile(memoryIndexFile, updated, 'utf-8')
}

export function registerToolHandlers(): void {
  // === FILE OPERATIONS ===

  ipcMain.handle('tools:readFile', async (_, workspace: string | null, path: string) => {
    const fullPath = safePath(workspace, path)
    const content = await readFile(fullPath, 'utf-8')
    if (content.length > 100000) {
      return content.slice(0, 100000) + '\n\n... [truncated, file too large]'
    }
    return content
  })

  ipcMain.handle('tools:writeFile', async (_, workspace: string | null, path: string, content: string) => {
    if (!path) return 'Error: file path is required'
    if (content === undefined || content === null) return 'Error: file content is required'
    const fullPath = safePath(workspace, path)
    const dir = join(fullPath, '..')
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }
    if (workspace && existsSync(fullPath)) {
      try {
        const existing = await readFile(fullPath, 'utf-8')
        await saveFileSnapshot(workspace, path, existing, 'before write_file overwrite')
      } catch {
        // ignore snapshot failure for unreadable/binary files
      }
    }
    await writeFile(fullPath, String(content), 'utf-8')
    return `File written: ${path}`
  })

  ipcMain.handle('tools:updateFile', async (_, workspace: string | null, path: string, oldContent: string, newContent: string) => {
    const fullPath = safePath(workspace, path)
    const content = await readFile(fullPath, 'utf-8')
    if (!content.includes(oldContent)) {
      throw new Error(`Could not find the specified content to replace in ${path}`)
    }
    if (workspace) {
      await saveFileSnapshot(workspace, path, content, 'before update_file')
    }
    const updated = content.replace(oldContent, newContent)
    await writeFile(fullPath, updated, 'utf-8')
    return `File updated: ${path}`
  })

  ipcMain.handle('tools:deleteFile', async (_, workspace: string | null, path: string) => {
    const fullPath = safePath(workspace, path)
    if (workspace && existsSync(fullPath)) {
      try {
        const current = await stat(fullPath)
        if (current.isFile()) {
          const content = await readFile(fullPath, 'utf-8')
          await saveFileSnapshot(workspace, path, content, 'before delete_file')
        }
      } catch {
        // ignore snapshot failure for unreadable/binary files
      }
    }
    await rm(fullPath, { recursive: true })
    return `Deleted: ${path}`
  })

  ipcMain.handle('tools:listDirectory', async (_, workspace: string | null, path: string) => {
    const fullPath = safePath(workspace, path)
    const entries = await readdir(fullPath, { withFileTypes: true })
    const items = entries.map((e) => {
      const suffix = e.isDirectory() ? '/' : ''
      return `${e.name}${suffix}`
    })
    return items.join('\n')
  })

  ipcMain.handle('tools:searchFiles', async (_, workspace: string | null, query: string, searchPath: string) => {
    const basePath = safePath(workspace, searchPath)
    const results: string[] = []
    const MAX_RESULTS = 50
    const MAX_FILE_SIZE = 512 * 1024

    async function searchDir(dir: string, depth: number): Promise<void> {
      if (depth > 10 || results.length >= MAX_RESULTS) return
      const entries = await readdir(dir, { withFileTypes: true })
      for (const entry of entries) {
        if (results.length >= MAX_RESULTS) break
        const fullPath = join(dir, entry.name)
        if (entry.isDirectory()) {
          if (['node_modules', '.git', 'dist', 'out', '.next', '__pycache__', '.acnoryx'].includes(entry.name)) continue
          await searchDir(fullPath, depth + 1)
        } else {
          if (/\.(exe|dll|so|woff|woff2|png|jpg|gif|ico|pdf)$/.test(entry.name)) continue
          try {
            const fileStat = await stat(fullPath)
            if (fileStat.size > MAX_FILE_SIZE) continue
            const content = await readFile(fullPath, 'utf-8')
            const lines = content.split('\n')
            for (let i = 0; i < lines.length; i++) {
              if (lines[i].includes(query)) {
                const relPath = relative(basePath, fullPath)
                results.push(`${relPath}:${i + 1}: ${lines[i].trim()}`)
                if (results.length >= MAX_RESULTS) break
              }
            }
          } catch { /* skip binary/unreadable */ }
        }
      }
    }

    await searchDir(basePath, 0)
    return results.length > 0 ? results.join('\n') : `No results found for "${query}"`
  })

  // === ENHANCED FILE/FOLDER OPERATIONS ===

  ipcMain.handle('tools:copyFile', async (_, workspace: string | null, src: string, dest: string) => {
    const srcPath = safePath(workspace, src)
    const destPath = safePath(workspace, dest)
    const srcStat = await stat(srcPath)
    const destDir = dirname(destPath)
    if (!existsSync(destDir)) await mkdir(destDir, { recursive: true })
    if (srcStat.isDirectory()) {
      await cp(srcPath, destPath, { recursive: true })
    } else {
      await copyFile(srcPath, destPath)
    }
    return `Copied: ${src} → ${dest}`
  })

  ipcMain.handle('tools:moveFile', async (_, workspace: string | null, src: string, dest: string) => {
    const srcPath = safePath(workspace, src)
    const destPath = safePath(workspace, dest)
    const destDir = dirname(destPath)
    if (!existsSync(destDir)) await mkdir(destDir, { recursive: true })
    await rename(srcPath, destPath)
    return `Moved: ${src} → ${dest}`
  })

  ipcMain.handle('tools:fileInfo', async (_, workspace: string | null, path: string) => {
    const fullPath = safePath(workspace, path)
    const s = await stat(fullPath)
    const hash = s.isFile()
      ? createHash('md5').update(await readFile(fullPath)).digest('hex')
      : null
    return JSON.stringify({
      name: basename(fullPath),
      path: relative(workspace || '', fullPath),
      size: s.size,
      isDirectory: s.isDirectory(),
      isFile: s.isFile(),
      ext: extname(fullPath),
      modified: s.mtime.toISOString(),
      created: s.birthtime.toISOString(),
      md5: hash
    }, null, 2)
  })

  ipcMain.handle('tools:createDirectory', async (_, workspace: string | null, path: string) => {
    const fullPath = safePath(workspace, path)
    await mkdir(fullPath, { recursive: true })
    return `Directory created: ${path}`
  })

  ipcMain.handle('tools:fileExists', async (_, workspace: string | null, path: string) => {
    try {
      const fullPath = safePath(workspace, path)
      await access(fullPath, fsConstants.F_OK)
      return 'true'
    } catch {
      return 'false'
    }
  })

  ipcMain.handle('tools:matchFiles', async (_, workspace: string | null, pattern: string, searchPath: string) => {
    const basePath = safePath(workspace, searchPath || '.')
    const results: string[] = []
    const MAX = 200
    const regex = new RegExp(pattern.replace(/\./g, '\\.').replace(/\*/g, '.*').replace(/\?/g, '.'), 'i')

    async function walkDir(dir: string, depth: number): Promise<void> {
      if (depth > 10 || results.length >= MAX) return
      const entries = await readdir(dir, { withFileTypes: true })
      for (const entry of entries) {
        if (results.length >= MAX) break
        const relPath = relative(basePath, join(dir, entry.name))
        if (entry.isDirectory()) {
          if (['node_modules', '.git', 'dist', 'out', '.next', '__pycache__'].includes(entry.name)) continue
          if (regex.test(relPath + '/')) results.push(relPath + '/')
          await walkDir(join(dir, entry.name), depth + 1)
        } else {
          if (regex.test(relPath)) results.push(relPath)
        }
      }
    }

    await walkDir(basePath, 0)
    return results.length > 0 ? results.join('\n') : `No files matching "${pattern}"`
  })

  ipcMain.handle('tools:duplicateFile', async (_, workspace: string | null, path: string) => {
    const srcPath = safePath(workspace, path)
    const ext = extname(srcPath)
    const base = basename(srcPath, ext)
    const dir = dirname(srcPath)
    let counter = 1
    let destPath = join(dir, `${base}_copy${ext}`)
    while (existsSync(destPath)) {
      counter++
      destPath = join(dir, `${base}_copy${counter}${ext}`)
    }
    const s = await stat(srcPath)
    if (s.isDirectory()) {
      await cp(srcPath, destPath, { recursive: true })
    } else {
      await copyFile(srcPath, destPath)
    }
    const relDest = relative(workspace || '', destPath)
    return `Duplicated: ${path} → ${relDest}`
  })

  ipcMain.handle('tools:readFileChunk', async (_, workspace: string | null, path: string, startLine?: number, maxLines?: number) => {
    const fullPath = safePath(workspace, path)
    const content = await readFile(fullPath, 'utf-8')
    const lines = content.split(/\r?\n/)
    const from = Math.max(1, Number(startLine || 1))
    const limit = Math.min(Math.max(1, Number(maxLines || 200)), 500)
    const slice = lines.slice(from - 1, from - 1 + limit)
    const endLine = Math.min(lines.length, from + slice.length - 1)
    return JSON.stringify({
      path,
      startLine: from,
      endLine,
      totalLines: lines.length,
      hasMore: endLine < lines.length,
      content: slice.join('\n')
    }, null, 2)
  })

  ipcMain.handle('tools:summarizeFile', async (_, workspace: string | null, path: string) => {
    const fullPath = safePath(workspace, path)
    const s = await stat(fullPath)
    if (!s.isFile()) throw new Error('summarizeFile only supports files')
    const content = await readFile(fullPath, 'utf-8')
    const lines = content.split(/\r?\n/)
    const summary = {
      path,
      size: s.size,
      totalLines: lines.length,
      firstNonEmptyLine: lines.find((line) => line.trim().length > 0) || '',
      preview: summarizeTextChunk(content),
      truncated: content.length > 4000
    }
    return JSON.stringify(summary, null, 2)
  })

  ipcMain.handle('tools:listFileHistory', async (_, workspace: string | null, path: string) => {
    if (!workspace) throw new Error('No workspace selected')
    const { acnoryxDir } = await ensureAcnoryxPaths(workspace)
    const historyDir = join(acnoryxDir, 'file-history', sanitizeHistorySegment(path))
    if (!existsSync(historyDir)) return '[]'
    const entries = await readdir(historyDir, { withFileTypes: true })
    const snapshots = [] as Array<{ snapshot: string; timestamp: string; reason: string }>
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue
      try {
        const payload = JSON.parse(await readFile(join(historyDir, entry.name), 'utf-8'))
        snapshots.push({
          snapshot: entry.name,
          timestamp: payload.timestamp || entry.name.replace(/\.json$/i, ''),
          reason: payload.reason || 'snapshot'
        })
      } catch {
        // ignore broken snapshot entries
      }
    }
    snapshots.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    return JSON.stringify(snapshots, null, 2)
  })

  ipcMain.handle('tools:restoreFileHistory', async (_, workspace: string | null, path: string, snapshot: string) => {
    if (!workspace) throw new Error('No workspace selected')
    const fullPath = safePath(workspace, path)
    const { acnoryxDir } = await ensureAcnoryxPaths(workspace)
    const historyDir = join(acnoryxDir, 'file-history', sanitizeHistorySegment(path))
    const snapshotPath = join(historyDir, snapshot)
    if (!existsSync(snapshotPath)) throw new Error(`Snapshot not found: ${snapshot}`)
    const payload = JSON.parse(await readFile(snapshotPath, 'utf-8')) as { content?: string }
    const currentContent = existsSync(fullPath) ? await readFile(fullPath, 'utf-8') : ''
    await saveFileSnapshot(workspace, path, currentContent, `before restore ${snapshot}`)
    const dir = dirname(fullPath)
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(fullPath, payload.content || '', 'utf-8')
    return `Restored ${path} from ${snapshot}`
  })

  // === TERMINAL ===

  ipcMain.handle('tools:runCommand', async (_, workspace: string | null, command: string, cwd?: string) => {
    const workDir = cwd ? safePath(workspace, cwd) : (workspace || process.cwd())

    // Security: block system-destructive commands
    const blocked = ['rm -rf /', 'format c:', 'del /s /q c:\\', 'mkfs', 'dd if=']
    if (blocked.some((d) => command.toLowerCase().includes(d))) {
      throw new Error('Command blocked: potentially destructive system-level operation')
    }

    // Ensure command stays within workspace context
    if (!workspace) throw new Error('No workspace selected for command execution')

    try {
      const isWin = process.platform === 'win32'
      const { stdout, stderr } = await execAsync(command, {
        cwd: workDir,
        timeout: 60000, // 60s timeout
        maxBuffer: 2 * 1024 * 1024,
        env: { ...process.env, WORKSPACE: workspace },
        shell: isWin ? 'powershell.exe' : '/bin/sh'
      })
      const output = (stdout + (stderr ? `\nSTDERR:\n${stderr}` : '')).trim()
      if (output.length > 50000) {
        return output.slice(0, 50000) + '\n\n... [output truncated]'
      }
      return output || '(no output)'
    } catch (err) {
      const error = err as { message?: string; stdout?: string; stderr?: string; code?: number }
      const output = `Exit code: ${error.code || 'unknown'}\n${error.stdout || ''}${error.stderr ? '\nSTDERR:\n' + error.stderr : ''}`
      return `Command failed: ${error.message || ''}\n${output}`.slice(0, 50000)
    }
  })

  // === MEMORY ===

  ipcMain.handle('tools:saveMemory', async (_, workspace: string | null, key: string, value: string) => {
    if (!workspace) throw new Error('No workspace selected')
    const { memoryDir, memoryIndexFile } = await ensureAcnoryxPaths(workspace)
    const slug = slugifyMemoryKey(key)
    const topicFile = join(memoryDir, `${slug}.md`)
    const topicPath = `memory/${slug}.md`
    const body = `# ${key}\n\n${String(value || '').trim()}\n\nUpdated: ${new Date().toISOString()}\n`
    await writeFile(topicFile, body, 'utf-8')
    await upsertMemoryIndex(memoryIndexFile, key, topicPath, value)
    return `Memory saved: ${key} -> ${topicPath}`
  })

  ipcMain.handle('tools:readMemory', async (_, workspace: string | null, key?: string) => {
    if (!workspace) throw new Error('No workspace selected')
    const { acnoryxDir, memoryDir, memoryIndexFile } = await ensureAcnoryxPaths(workspace)
    if (!key) {
      return (await readTextIfExists(memoryIndexFile)) || '# MEMORY\n\n(no entries yet)'
    }

    const slug = slugifyMemoryKey(key)
    const topicFile = join(memoryDir, `${slug}.md`)
    if (existsSync(topicFile)) {
      return await readFile(topicFile, 'utf-8')
    }

    const indexContent = await readTextIfExists(memoryIndexFile)
    if (indexContent) {
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const match = indexContent.match(new RegExp(`^- ${escapedKey} -> ([^\s]+)`, 'm'))
      if (match) {
        const indexedFile = join(acnoryxDir, ...match[1].split('/'))
        if (existsSync(indexedFile)) {
          return await readFile(indexedFile, 'utf-8')
        }
      }
    }

    return '(not found)'
  })

  ipcMain.handle('tools:logAttempt', async (_, workspace: string | null, task: string, approach: string, error: string, lesson: string) => {
    if (!workspace) throw new Error('No workspace selected')
    const { memoryDir, memoryIndexFile } = await ensureAcnoryxPaths(workspace)
    const attemptsFile = join(memoryDir, 'attempts.md')
    const existing = await readTextIfExists(attemptsFile)
    const entry = [
      `## ${new Date().toISOString()}`,
      `- Task: ${task}`,
      `- Approach: ${approach}`,
      `- Error: ${error}`,
      `- Lesson: ${lesson}`,
      ''
    ].join('\n')
    const content = existing ? `${existing.trimEnd()}\n\n${entry}` : `# Attempts\n\n${entry}`
    await writeFile(attemptsFile, content, 'utf-8')
    await upsertMemoryIndex(memoryIndexFile, 'Attempts', 'memory/attempts.md', `Latest lesson: ${lesson}`)
    return `Failure logged for task: "${task}" - Lesson: "${lesson}"`
  })

  // === GIT ===

  ipcMain.handle('tools:checkGit', async () => {
    try {
      await execAsync('git --version', { timeout: 5000 })
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('tools:gitCommit', async (_, workspace: string | null, message: string) => {
    if (!workspace) throw new Error('No workspace selected')
    // Check if it's a git repo, if not init it
    if (!existsSync(join(workspace, '.git'))) {
      await gitExec(workspace, 'init')
      // Create .gitignore for internal browser state
      const gitignore = join(workspace, '.gitignore')
      if (!existsSync(gitignore)) {
        await writeFile(gitignore, 'node_modules/\nbrowser-data/\n', 'utf-8')
      }
    }
    await gitExec(workspace, 'add -A')
    const result = await gitExec(workspace, `commit -m "${message.replace(/"/g, '\\"')}" --allow-empty`)
    return result
  })

  ipcMain.handle('tools:gitRevert', async (_, workspace: string | null, commit?: string) => {
    if (!workspace) throw new Error('No workspace selected')
    const target = commit || 'HEAD~1'
    const result = await gitExec(workspace, `reset --hard ${target}`)
    return `Reverted to ${target}: ${result}`
  })

  // === WORKSPACE MANAGEMENT ===

  ipcMain.handle('tools:initWorkspace', async (_, workspace: string, sourcePath?: string) => {
    // Create workspace directory
    if (!existsSync(workspace)) {
      await mkdir(workspace, { recursive: true })
    }

    // If source path provided, copy it into workspace
    if (sourcePath && existsSync(sourcePath)) {
      await cp(sourcePath, workspace, { recursive: true })
    }

    await ensureAcnoryxPaths(workspace)

    // Initialize git repo
    if (!existsSync(join(workspace, '.git'))) {
      await gitExec(workspace, 'init')
      await writeFile(join(workspace, '.gitignore'), 'node_modules/\nbrowser-data/\n', 'utf-8')
      await gitExec(workspace, 'add -A')
      await gitExec(workspace, 'commit -m "Initial workspace setup" --allow-empty')
    }

    return `Workspace initialized: ${workspace}`
  })

  ipcMain.handle('tools:resetWorkspace', async (_, workspace: string) => {
    if (!workspace || !existsSync(workspace)) throw new Error('Workspace not found')
    // Remove all contents except .git
    const entries = await readdir(workspace)
    for (const entry of entries) {
      if (entry === '.git') continue
      await rm(join(workspace, entry), { recursive: true })
    }
    await ensureAcnoryxPaths(workspace)
    await gitExec(workspace, 'add -A')
    await gitExec(workspace, 'commit -m "Workspace reset" --allow-empty')
    return 'Workspace reset complete'
  })

  ipcMain.handle('tools:exportWorkspace', async (_, workspace: string, targetPath: string) => {
    if (!workspace || !existsSync(workspace)) throw new Error('Workspace not found')
    if (!targetPath) throw new Error('Target path required')

    // Copy workspace to target, excluding internal metadata
    if (!existsSync(targetPath)) {
      await mkdir(targetPath, { recursive: true })
    }

    const entries = await readdir(workspace, { withFileTypes: true })
    for (const entry of entries) {
      if (['.git', '.acnoryx', 'node_modules', 'memory', 'research', 'web-summaries', 'attachments', 'file-history', 'browser-data', 'MEMORY.md', 'browser-history.json'].includes(entry.name)) continue
      const src = join(workspace, entry.name)
      const dst = join(targetPath, entry.name)
      await cp(src, dst, { recursive: true })
    }

    return `Exported workspace to: ${targetPath}`
  })

  // === BROWSER (Playwright-based) ===

  let browserContext: {
    browser: any | null
    tabs: Map<string, any>
    activeTabId: string | null
  } = { browser: null, tabs: new Map(), activeTabId: null }

  const createBrowserTabId = () => `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`

  async function ensureBrowser(): Promise<typeof browserContext> {
    if (browserContext.browser) return browserContext

    try {
      // Dynamic import playwright - it may not be installed
      const { chromium } = await import('playwright')
      const browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      })
      const context = await browser.newContext({
        viewport: { width: 1280, height: 720 }
      })
      const page = await context.newPage()
      const initialTabId = createBrowserTabId()
      browserContext = {
        browser,
        tabs: new Map([[initialTabId, page]]),
        activeTabId: initialTabId
      }
      return browserContext
    } catch {
      throw new Error('Browser automation requires Playwright. Install it with: npm install playwright')
    }
  }

  async function getBrowserTab(tabId?: string, createIfMissing = true): Promise<{ tabId: string; page: any }> {
    const context = await ensureBrowser()

    if (tabId && context.tabs.has(tabId)) {
      context.activeTabId = tabId
      return { tabId, page: context.tabs.get(tabId) }
    }

    if (context.activeTabId && context.tabs.has(context.activeTabId)) {
      return { tabId: context.activeTabId, page: context.tabs.get(context.activeTabId) }
    }

    if (!createIfMissing) {
      throw new Error('No browser tab available')
    }

    const pwContext = context.browser.contexts()[0]
    const page = await pwContext.newPage()
    const newTabId = createBrowserTabId()
    context.tabs.set(newTabId, page)
    context.activeTabId = newTabId
    return { tabId: newTabId, page }
  }

  async function getPageTitle(page: any): Promise<string> {
    try {
      return await page.evaluate(() => document.title || '')
    } catch {
      return ''
    }
  }

  ipcMain.handle('tools:browserActivateTab', async (_, tabId: string) => {
    const context = await ensureBrowser()
    if (!context.tabs.has(tabId)) throw new Error(`Unknown browser tab: ${tabId}`)
    context.activeTabId = tabId
    const page = context.tabs.get(tabId)
    const title = await getPageTitle(page)
    return `Active tab ID: ${tabId}\nTitle: ${title}`
  })

  ipcMain.handle('tools:browserNavigate', async (_, url: string, tabId?: string) => {
    const { page, tabId: resolvedTabId } = await getBrowserTab(tabId)
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const title = await getPageTitle(page)
    const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 3000) || '')
    return `Tab ID: ${resolvedTabId}\nNavigated to: ${page.url()}\nTitle: ${title}\nContent preview:\n${bodyText}`
  })

  ipcMain.handle('tools:browserScreenshot', async (_, fullPage: boolean, tabId?: string) => {
    const { page } = await getBrowserTab(tabId, false)
    const buffer = await page.screenshot({ fullPage, type: 'png' })
    return `data:image/png;base64,${Buffer.from(buffer).toString('base64')}`
  })

  ipcMain.handle('tools:browserClick', async (_, selector?: string, x?: number, y?: number, tabId?: string) => {
    const { page, tabId: resolvedTabId } = await getBrowserTab(tabId, false)
    if (selector) {
      await page.click(selector, { timeout: 10000 })
      return `Tab ID: ${resolvedTabId}\nClicked element: ${selector}`
    } else if (x !== undefined && y !== undefined) {
      await page.click(`body`, { position: { x, y } })
      return `Tab ID: ${resolvedTabId}\nClicked at position (${x}, ${y})`
    }
    throw new Error('Either selector or x,y coordinates required')
  })

  ipcMain.handle('tools:browserType', async (_, selector: string | undefined, text: string, submit: boolean, tabId?: string) => {
    const { page, tabId: resolvedTabId } = await getBrowserTab(tabId, false)
    if (selector) {
      await page.fill(selector, text)
      if (submit) {
        await page.evaluate((sel: string) => {
          const el = document.querySelector(sel) as HTMLElement
          el?.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter' }))
        }, selector)
      }
      return `Tab ID: ${resolvedTabId}\nTyped "${text.slice(0, 50)}${text.length > 50 ? '...' : ''}" into ${selector}${submit ? ' and submitted' : ''}`
    }
    throw new Error('Selector required for typing')
  })

  ipcMain.handle('tools:browserExtract', async (_, selector: string, attribute?: string, tabId?: string) => {
    const { page, tabId: resolvedTabId } = await getBrowserTab(tabId, false)
    const result = await page.evaluate(({ sel, attr }: { sel: string; attr?: string }) => {
      const elements = document.querySelectorAll(sel)
      return Array.from(elements).map((el) => {
        if (attr) return el.getAttribute(attr) || ''
        return (el as HTMLElement).textContent || ''
      }).join('\n')
    }, { sel: selector, attr: attribute })
    return `Tab ID: ${resolvedTabId}\n${result || '(no content found)'}`
  })

  ipcMain.handle('tools:browserDom', async (_, selector?: string, tabId?: string) => {
    const { page, tabId: resolvedTabId } = await getBrowserTab(tabId, false)
    const result = await page.evaluate((sel?: string) => {
      const root = sel ? document.querySelector(sel) : document.body
      if (!root) return '(element not found)'

      const output: string[] = []
      const links: string[] = []
      const inputs: string[] = []

      function walk(node: Element, depth: number) {
        const tag = node.tagName.toLowerCase()
        const id = node.id ? `#${node.id}` : ''
        const cls = node.className && typeof node.className === 'string'
          ? '.' + node.className.trim().split(/\s+/).join('.')
          : ''
        const text = (node as HTMLElement).innerText?.slice(0, 100) || ''

        // Collect links
        if (tag === 'a') {
          const href = node.getAttribute('href') || ''
          links.push(`${text.slice(0, 60)} → ${href}`)
        }

        // Collect form inputs
        if (['input', 'textarea', 'select', 'button'].includes(tag)) {
          const type = node.getAttribute('type') || tag
          const name = node.getAttribute('name') || node.getAttribute('placeholder') || ''
          const value = (node as HTMLInputElement).value || ''
          inputs.push(`[${type}] ${name ? name + '=' : ''}${value.slice(0, 40)} (${tag}${id}${cls})`)
        }

        // Output structure (max depth 4)
        if (depth <= 4 && text.trim()) {
          const indent = '  '.repeat(depth)
          output.push(`${indent}<${tag}${id}${cls}> ${text.slice(0, 80).replace(/\n/g, ' ')}`)
        }

        if (depth < 4) {
          for (const child of Array.from(node.children)) {
            walk(child, depth + 1)
          }
        }
      }

      walk(root, 0)

      let result = '=== DOM STRUCTURE ===\n'
      result += output.slice(0, 100).join('\n')
      if (links.length > 0) {
        result += '\n\n=== LINKS ===\n'
        result += links.slice(0, 30).join('\n')
      }
      if (inputs.length > 0) {
        result += '\n\n=== FORM INPUTS ===\n'
        result += inputs.slice(0, 20).join('\n')
      }
      return result
    }, selector)
    return `Tab ID: ${resolvedTabId}\n${result || '(empty page)'}`
  })

  // Browser new tab
  ipcMain.handle('tools:browserNewTab', async (_, url: string) => {
    const context = await ensureBrowser()
    const pwContext = context.browser.contexts()[0]
    const page = await pwContext.newPage()
    const newTabId = createBrowserTabId()
    context.tabs.set(newTabId, page)
    context.activeTabId = newTabId
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const title = await getPageTitle(page)
    return `Tab ID: ${newTabId}\nOpened new tab: ${page.url()}\nTitle: ${title}`
  })

  // Browser close tab
  ipcMain.handle('tools:browserCloseTab', async (_, tabId?: string) => {
    const context = await ensureBrowser()
    const closingTabId = tabId || context.activeTabId
    if (!closingTabId || !context.tabs.has(closingTabId)) {
      throw new Error('Browser tab not found')
    }
    const page = context.tabs.get(closingTabId)
    await page.close()
    context.tabs.delete(closingTabId)

    const remainingTabId = Array.from(context.tabs.keys()).pop() || null
    context.activeTabId = remainingTabId
    if (remainingTabId) {
      const remainingPage = context.tabs.get(remainingTabId)
      const title = await getPageTitle(remainingPage)
      return `Closed tab ID: ${closingTabId}\nActive tab ID: ${remainingTabId}\nTitle: ${title}`
    }
    return `Closed tab ID: ${closingTabId}\nNo tabs remaining.`
  })

  // Browser crop screenshot
  ipcMain.handle('tools:browserCrop', async (_, x: number, y: number, width: number, height: number, tabId?: string) => {
    const { page } = await getBrowserTab(tabId, false)
    const buffer = await page.screenshot({ clip: { x, y, width, height }, type: 'png' })
    return `data:image/png;base64,${Buffer.from(buffer).toString('base64')}`
  })

  // Web search via DuckDuckGo HTML (using fetch, no Playwright dependency)
  ipcMain.handle('tools:webSearch', async (_, query: string, engine: string, numResults: number) => {
    try {
      const searchUrl = engine === 'bing'
        ? `https://www.bing.com/search?q=${encodeURIComponent(query)}&count=${numResults}`
        : `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`

      const response = await fetch(searchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        signal: AbortSignal.timeout(15000)
      })

      if (!response.ok) {
        return `Search error: HTTP ${response.status}`
      }

      const html = await response.text()
      const results: { title: string; url: string; snippet: string }[] = []

      if (engine === 'bing') {
        // Parse Bing results
        const bingRegex = /<li class="b_algo"[^>]*>[\s\S]*?<h2><a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a><\/h2>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/gi
        let match
        while ((match = bingRegex.exec(html)) !== null && results.length < numResults) {
          results.push({
            title: match[2].replace(/<[^>]+>/g, '').trim(),
            url: match[1],
            snippet: match[3].replace(/<[^>]+>/g, '').trim().slice(0, 200)
          })
        }
      } else {
        // Parse DuckDuckGo HTML results
        const ddgRegex = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi
        let match
        while ((match = ddgRegex.exec(html)) !== null && results.length < numResults) {
          let url = match[1]
          // DuckDuckGo wraps URLs in redirect links
          const udParam = url.match(/uddg=([^&]+)/)
          if (udParam) url = decodeURIComponent(udParam[1])
          results.push({
            title: match[2].replace(/<[^>]+>/g, '').trim(),
            url: url,
            snippet: match[3].replace(/<[^>]+>/g, '').trim().slice(0, 200)
          })
        }
      }

      if (results.length === 0) return `No results found for: "${query}"`

      return results.map((r, i) =>
        `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.snippet}`
      ).join('\n\n')
    } catch (err) {
      return `Search error: ${err instanceof Error ? err.message : String(err)}`
    }
  })

  // Web scrape: fetch URL and extract text content (using fetch, no Playwright)
  ipcMain.handle('tools:webScrape', async (_, url: string, maxLength: number) => {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        },
        signal: AbortSignal.timeout(20000)
      })

      if (!response.ok) {
        return `Scrape error: HTTP ${response.status}`
      }

      const html = await response.text()

      // Extract title
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : '(no title)'

      // Strip scripts, styles, nav, footer, header, aside
      let cleaned = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<nav[\s\S]*?<\/nav>/gi, '')
        .replace(/<footer[\s\S]*?<\/footer>/gi, '')
        .replace(/<header[\s\S]*?<\/header>/gi, '')
        .replace(/<aside[\s\S]*?<\/aside>/gi, '')

      // Convert common block elements to newlines
      cleaned = cleaned
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')

      // Decode HTML entities
      cleaned = cleaned
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')

      // Collapse whitespace
      cleaned = cleaned
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s*\n/g, '\n\n')
        .trim()
        .slice(0, maxLength || 5000)

      return `Title: ${title}\nURL: ${url}\n\n${cleaned}`
    } catch (err) {
      return `Scrape error: ${err instanceof Error ? err.message : String(err)}`
    }
  })
}
