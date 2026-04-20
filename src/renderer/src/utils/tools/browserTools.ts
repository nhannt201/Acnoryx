/**
 * Browser tool executors — navigate, screenshot, click, type, extract, dom, new_tab, close_tab, crop
 */
import type { ToolCall, ToolResult } from '@/types'

export async function executeBrowserNavigate(call: ToolCall): Promise<ToolResult> {
  const url = call.arguments.url as string
  const result = await window.api.tools.browserNavigate(url)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserScreenshot(call: ToolCall): Promise<ToolResult> {
  const fullPage = (call.arguments.full_page as boolean) || false
  const result = await window.api.tools.browserScreenshot(fullPage)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserClick(call: ToolCall): Promise<ToolResult> {
  const selector = (call.arguments.selector as string) || undefined
  const x = (call.arguments.x as number) || undefined
  const y = (call.arguments.y as number) || undefined
  const result = await window.api.tools.browserClick(selector, x, y)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserType(call: ToolCall): Promise<ToolResult> {
  const selector = (call.arguments.selector as string) || undefined
  const text = call.arguments.text as string
  const submit = (call.arguments.submit as boolean) || false
  const result = await window.api.tools.browserType(selector, text, submit)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserExtract(call: ToolCall): Promise<ToolResult> {
  const selector = call.arguments.selector as string
  const attribute = (call.arguments.attribute as string) || undefined
  const result = await window.api.tools.browserExtract(selector, attribute)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserDom(call: ToolCall): Promise<ToolResult> {
  const selector = (call.arguments.selector as string) || undefined
  const result = await window.api.tools.browserDom(selector)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserNewTab(call: ToolCall): Promise<ToolResult> {
  const url = call.arguments.url as string
  const result = await window.api.tools.browserNewTab(url)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserCloseTab(call: ToolCall): Promise<ToolResult> {
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserCloseTab(tabId)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserCrop(call: ToolCall): Promise<ToolResult> {
  const x = call.arguments.x as number
  const y = call.arguments.y as number
  const width = call.arguments.width as number
  const height = call.arguments.height as number
  const result = await window.api.tools.browserCrop(x, y, width, height)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export const BROWSER_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  browser_navigate: (c) => executeBrowserNavigate(c),
  browser_screenshot: (c) => executeBrowserScreenshot(c),
  browser_click: (c) => executeBrowserClick(c),
  browser_type: (c) => executeBrowserType(c),
  browser_extract: (c) => executeBrowserExtract(c),
  browser_dom: (c) => executeBrowserDom(c),
  browser_new_tab: (c) => executeBrowserNewTab(c),
  browser_close_tab: (c) => executeBrowserCloseTab(c),
  browser_crop: (c) => executeBrowserCrop(c)
}
