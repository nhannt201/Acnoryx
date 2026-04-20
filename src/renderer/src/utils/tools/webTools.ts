/**
 * Web tool executors — web_search, web_scrape
 */
import type { ToolCall, ToolResult } from '@/types'
import {
  appendBrowserHistory,
  buildSearchUrl,
  extractTitle,
  openEphemeralBrowserTab,
  showBrowserUi
} from '@/utils/browserState'

export async function executeWebSearch(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const query = call.arguments.query as string
  const engine = (call.arguments.engine as string) || 'duckduckgo'
  const numResults = (call.arguments.num_results as number) || 5
  const result = await window.api.tools.webSearch(query, engine, numResults)
  const searchUrl = buildSearchUrl(query, engine)
  showBrowserUi()
  openEphemeralBrowserTab(searchUrl, `Search: ${query}`, 'search')
  await appendBrowserHistory(workspacePath, searchUrl, `Search: ${query}`)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeWebScrape(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const url = call.arguments.url as string
  const maxLength = (call.arguments.max_length as number) || 5000
  const result = await window.api.tools.webScrape(url, maxLength)
  const title = extractTitle(result) || url
  showBrowserUi()
  openEphemeralBrowserTab(url, title, 'scrape')
  await appendBrowserHistory(workspacePath, url, title)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export const WEB_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  web_search: (c, ws) => executeWebSearch(c, ws),
  web_scrape: (c, ws) => executeWebScrape(c, ws)
}
