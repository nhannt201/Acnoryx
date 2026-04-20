import { useAppStore } from '@/stores/appStore'
import type { BrowserTab } from '@/types'

const BROWSER_HISTORY_PATH = 'browser-history.json'

export function extractTabId(result: string): string | undefined {
  return result.match(/(?:Tab ID|Active tab ID|Closed tab ID):\s*([^\n]+)/i)?.[1]?.trim()
}

export function extractTitle(result: string): string | undefined {
  return result.match(/Title:\s*(.+)/i)?.[1]?.trim()
}

export function extractVisitedUrl(result: string): string | undefined {
  return result.match(/(?:Navigated to|Opened new tab):\s*([^\n]+)/i)?.[1]?.trim()
}

export function buildSearchUrl(query: string, engine = 'duckduckgo'): string {
  const encoded = encodeURIComponent(query)
  switch (engine.toLowerCase()) {
    case 'google':
      return `https://www.google.com/search?q=${encoded}`
    case 'bing':
      return `https://www.bing.com/search?q=${encoded}`
    default:
      return `https://duckduckgo.com/?q=${encoded}`
  }
}

export function showBrowserUi(): void {
  useAppStore.getState().showBrowserPanel()
}

export function syncBrowserTab(tab: BrowserTab): void {
  useAppStore.getState().upsertBrowserTab(tab)
}

export function openEphemeralBrowserTab(url: string, title?: string, prefix = 'web'): BrowserTab {
  const tab = {
    id: `${prefix}:${crypto.randomUUID()}`,
    url,
    title: title || url
  }
  syncBrowserTab(tab)
  return tab
}

export async function appendBrowserHistory(workspacePath: string | null, url?: string, title?: string): Promise<void> {
  if (!workspacePath || !url) return

  let entries: Array<{ url: string; title: string; timestamp: number }> = []
  try {
    const existing = await window.api.tools.readFile(workspacePath, BROWSER_HISTORY_PATH)
    entries = JSON.parse(existing)
  } catch {
    entries = []
  }

  const nextEntry = { url, title: title || url, timestamp: Date.now() }
  const lastEntry = entries[entries.length - 1]
  if (!lastEntry || lastEntry.url !== nextEntry.url || lastEntry.title !== nextEntry.title) {
    entries.push(nextEntry)
  }

  if (entries.length > 200) {
    entries = entries.slice(-200)
  }

  await window.api.tools.writeFile(workspacePath, BROWSER_HISTORY_PATH, JSON.stringify(entries, null, 2))
}