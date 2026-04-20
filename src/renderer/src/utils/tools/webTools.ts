/**
 * Web tool executors — web_search, web_scrape
 */
import type { ToolCall, ToolResult } from '@/types'

export async function executeWebSearch(call: ToolCall): Promise<ToolResult> {
  const query = call.arguments.query as string
  const engine = (call.arguments.engine as string) || 'duckduckgo'
  const numResults = (call.arguments.num_results as number) || 5
  const result = await window.api.tools.webSearch(query, engine, numResults)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeWebScrape(call: ToolCall): Promise<ToolResult> {
  const url = call.arguments.url as string
  const maxLength = (call.arguments.max_length as number) || 5000
  const result = await window.api.tools.webScrape(url, maxLength)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export const WEB_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  web_search: (c) => executeWebSearch(c),
  web_scrape: (c) => executeWebScrape(c)
}
