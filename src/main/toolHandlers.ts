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
    await writeFile(fullPath, String(content), 'utf-8')
    return `File written: ${path}`
  })

  ipcMain.handle('tools:updateFile', async (_, workspace: string | null, path: string, oldContent: string, newContent: string) => {
    const fullPath = safePath(workspace, path)
    const content = await readFile(fullPath, 'utf-8')
    if (!content.includes(oldContent)) {
      throw new Error(`Could not find the specified content to replace in ${path}`)
    }
    const updated = content.replace(oldContent, newContent)
    await writeFile(fullPath, updated, 'utf-8')
    return `File updated: ${path}`
  })

  ipcMain.handle('tools:deleteFile', async (_, workspace: string | null, path: string) => {
    const fullPath = safePath(workspace, path)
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
    const memoryDir = join(workspace, '.acnoryx')
    const memoryFile = join(memoryDir, 'memory.json')

    if (!existsSync(memoryDir)) {
      await mkdir(memoryDir, { recursive: true })
    }

    let memory: Record<string, string> = {}
    if (existsSync(memoryFile)) {
      try {
        const content = await readFile(memoryFile, 'utf-8')
        memory = JSON.parse(content)
      } catch { /* start fresh */ }
    }

    memory[key] = value
    await writeFile(memoryFile, JSON.stringify(memory, null, 2), 'utf-8')
    return `Memory saved: ${key}`
  })

  ipcMain.handle('tools:readMemory', async (_, workspace: string | null, key?: string) => {
    if (!workspace) throw new Error('No workspace selected')
    const memoryFile = join(workspace, '.acnoryx', 'memory.json')

    if (!existsSync(memoryFile)) return key ? '(not found)' : '{}'

    const content = await readFile(memoryFile, 'utf-8')
    const memory = JSON.parse(content)
    if (key) return memory[key] || '(not found)'
    return JSON.stringify(memory, null, 2)
  })

  ipcMain.handle('tools:logAttempt', async (_, workspace: string | null, task: string, approach: string, error: string, lesson: string) => {
    if (!workspace) throw new Error('No workspace selected')
    const memoryDir = join(workspace, '.acnoryx')
    const failFile = join(memoryDir, 'failures.json')

    if (!existsSync(memoryDir)) {
      await mkdir(memoryDir, { recursive: true })
    }

    let failures: Array<{ task: string; approach: string; error: string; lesson: string; timestamp: number }> = []
    if (existsSync(failFile)) {
      try {
        const content = await readFile(failFile, 'utf-8')
        failures = JSON.parse(content)
      } catch { /* start fresh */ }
    }

    failures.push({ task, approach, error, lesson, timestamp: Date.now() })
    // Keep last 100 entries max
    if (failures.length > 100) failures = failures.slice(-100)
    await writeFile(failFile, JSON.stringify(failures, null, 2), 'utf-8')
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
      // Create .gitignore for .acnoryx internal files
      const gitignore = join(workspace, '.gitignore')
      if (!existsSync(gitignore)) {
        await writeFile(gitignore, 'node_modules/\n.acnoryx/browser-data/\n', 'utf-8')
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

    // Initialize .acnoryx directory
    const acnoryxDir = join(workspace, '.acnoryx')
    if (!existsSync(acnoryxDir)) {
      await mkdir(acnoryxDir, { recursive: true })
      await writeFile(join(acnoryxDir, 'memory.json'), '{}', 'utf-8')
      await writeFile(join(acnoryxDir, 'failures.json'), '[]', 'utf-8')
    }

    // Initialize git repo
    if (!existsSync(join(workspace, '.git'))) {
      await gitExec(workspace, 'init')
      await writeFile(join(workspace, '.gitignore'), 'node_modules/\n.acnoryx/browser-data/\n', 'utf-8')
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
    // Re-create .acnoryx
    const acnoryxDir = join(workspace, '.acnoryx')
    await mkdir(acnoryxDir, { recursive: true })
    await writeFile(join(acnoryxDir, 'memory.json'), '{}', 'utf-8')
    await writeFile(join(acnoryxDir, 'failures.json'), '[]', 'utf-8')
    await gitExec(workspace, 'add -A')
    await gitExec(workspace, 'commit -m "Workspace reset" --allow-empty')
    return 'Workspace reset complete'
  })

  ipcMain.handle('tools:exportWorkspace', async (_, workspace: string, targetPath: string) => {
    if (!workspace || !existsSync(workspace)) throw new Error('Workspace not found')
    if (!targetPath) throw new Error('Target path required')

    // Copy workspace to target, excluding .git and .acnoryx
    if (!existsSync(targetPath)) {
      await mkdir(targetPath, { recursive: true })
    }

    const entries = await readdir(workspace, { withFileTypes: true })
    for (const entry of entries) {
      if (['.git', '.acnoryx', 'node_modules'].includes(entry.name)) continue
      const src = join(workspace, entry.name)
      const dst = join(targetPath, entry.name)
      await cp(src, dst, { recursive: true })
    }

    return `Exported workspace to: ${targetPath}`
  })

  // === BROWSER (Playwright-based) ===

  let browserContext: {
    page: { goto: Function; screenshot: Function; click: Function; fill: Function; evaluate: Function; content: Function; close: Function } | null
    browser: { close: Function } | null
  } = { page: null, browser: null }

  async function ensureBrowser(): Promise<typeof browserContext> {
    if (browserContext.page) return browserContext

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
      browserContext = { page: page as unknown as typeof browserContext.page, browser: browser as unknown as typeof browserContext.browser }
      return browserContext
    } catch {
      throw new Error('Browser automation requires Playwright. Install it with: npm install playwright')
    }
  }

  ipcMain.handle('tools:browserNavigate', async (_, url: string) => {
    const { page } = await ensureBrowser()
    if (!page) throw new Error('Browser not available')
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const title = await page.evaluate(() => document.title)
    const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 3000) || '')
    return `Navigated to: ${url}\nTitle: ${title}\nContent preview:\n${bodyText}`
  })

  ipcMain.handle('tools:browserScreenshot', async (_, fullPage: boolean) => {
    const { page } = await ensureBrowser()
    if (!page) throw new Error('Browser not available')
    const buffer = await page.screenshot({ fullPage, type: 'png' })
    return `data:image/png;base64,${Buffer.from(buffer).toString('base64')}`
  })

  ipcMain.handle('tools:browserClick', async (_, selector?: string, x?: number, y?: number) => {
    const { page } = await ensureBrowser()
    if (!page) throw new Error('Browser not available')
    if (selector) {
      await page.click(selector, { timeout: 10000 })
      return `Clicked element: ${selector}`
    } else if (x !== undefined && y !== undefined) {
      await page.click(`body`, { position: { x, y } })
      return `Clicked at position (${x}, ${y})`
    }
    throw new Error('Either selector or x,y coordinates required')
  })

  ipcMain.handle('tools:browserType', async (_, selector: string | undefined, text: string, submit: boolean) => {
    const { page } = await ensureBrowser()
    if (!page) throw new Error('Browser not available')
    if (selector) {
      await page.fill(selector, text)
      if (submit) {
        await page.evaluate((sel: string) => {
          const el = document.querySelector(sel) as HTMLElement
          el?.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter' }))
        }, selector)
      }
      return `Typed "${text.slice(0, 50)}${text.length > 50 ? '...' : ''}" into ${selector}${submit ? ' and submitted' : ''}`
    }
    throw new Error('Selector required for typing')
  })

  ipcMain.handle('tools:browserExtract', async (_, selector: string, attribute?: string) => {
    const { page } = await ensureBrowser()
    if (!page) throw new Error('Browser not available')
    const result = await page.evaluate(({ sel, attr }: { sel: string; attr?: string }) => {
      const elements = document.querySelectorAll(sel)
      return Array.from(elements).map((el) => {
        if (attr) return el.getAttribute(attr) || ''
        return (el as HTMLElement).textContent || ''
      }).join('\n')
    }, { sel: selector, attr: attribute })
    return result || '(no content found)'
  })

  ipcMain.handle('tools:browserDom', async (_, selector?: string) => {
    const { page } = await ensureBrowser()
    if (!page) throw new Error('Browser not available')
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
    return result || '(empty page)'
  })

  // Browser new tab
  ipcMain.handle('tools:browserNewTab', async (_, url: string) => {
    const { browser } = await ensureBrowser()
    if (!browser) throw new Error('Browser not available')
    const context = (browser as any).contexts()[0]
    const page = await context.newPage()
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    const title = await page.evaluate(() => document.title)
    // Update reference to new page
    browserContext.page = page
    return `Opened new tab: ${url}\nTitle: ${title}`
  })

  // Browser close tab
  ipcMain.handle('tools:browserCloseTab', async (_) => {
    const { page } = await ensureBrowser()
    if (!page) throw new Error('Browser not available')
    await page.close()
    // Switch to remaining page if any
    const context = (browserContext.browser as any).contexts()[0]
    const pages = context.pages()
    if (pages.length > 0) {
      browserContext.page = pages[pages.length - 1]
      const title = await browserContext.page!.evaluate(() => document.title)
      return `Tab closed. Switched to: ${title}`
    }
    browserContext.page = null
    return 'Tab closed. No tabs remaining.'
  })

  // Browser crop screenshot
  ipcMain.handle('tools:browserCrop', async (_, x: number, y: number, width: number, height: number) => {
    const { page } = await ensureBrowser()
    if (!page) throw new Error('Browser not available')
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
