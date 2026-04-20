/**
 * Browser tool executors — navigate, screenshot, click, type, extract, dom, new_tab, close_tab, crop
 */
import type { ToolCall, ToolResult } from '@/types'
import { useAppStore } from '@/stores/appStore'
import {
  appendBrowserHistory,
  extractTabId,
  extractTitle,
  extractVisitedUrl,
  showBrowserUi,
  syncBrowserTab
} from '@/utils/browserState'

export async function executeBrowserNavigate(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const url = call.arguments.url as string
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserNavigate(url, tabId)
  const resolvedTabId = extractTabId(result) || tabId
  const resolvedUrl = extractVisitedUrl(result) || url
  const title = extractTitle(result)
  if (resolvedTabId) {
    showBrowserUi()
    syncBrowserTab({ id: resolvedTabId, url: resolvedUrl, title: title || resolvedUrl })
  }
  await appendBrowserHistory(workspacePath, resolvedUrl, title)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserScreenshot(call: ToolCall): Promise<ToolResult> {
  const fullPage = (call.arguments.full_page as boolean) || false
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserScreenshot(fullPage, tabId)
  showBrowserUi()
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserClick(call: ToolCall): Promise<ToolResult> {
  const selector = (call.arguments.selector as string) || undefined
  const x = (call.arguments.x as number) || undefined
  const y = (call.arguments.y as number) || undefined
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserClick(selector, x, y, tabId)
  showBrowserUi()
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserType(call: ToolCall): Promise<ToolResult> {
  const selector = (call.arguments.selector as string) || undefined
  const text = call.arguments.text as string
  const submit = (call.arguments.submit as boolean) || false
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserType(selector, text, submit, tabId)
  showBrowserUi()
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserExtract(call: ToolCall): Promise<ToolResult> {
  const selector = call.arguments.selector as string
  const attribute = (call.arguments.attribute as string) || undefined
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserExtract(selector, attribute, tabId)
  showBrowserUi()
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserDom(call: ToolCall): Promise<ToolResult> {
  const selector = (call.arguments.selector as string) || undefined
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserDom(selector, tabId)
  showBrowserUi()
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserNewTab(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const url = call.arguments.url as string
  const result = await window.api.tools.browserNewTab(url)
  const tabId = extractTabId(result)
  const resolvedUrl = extractVisitedUrl(result) || url
  const title = extractTitle(result)
  if (tabId) {
    showBrowserUi()
    syncBrowserTab({ id: tabId, url: resolvedUrl, title: title || resolvedUrl })
  }
  await appendBrowserHistory(workspacePath, resolvedUrl, title)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserCloseTab(call: ToolCall): Promise<ToolResult> {
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserCloseTab(tabId)
  const closedTabId = tabId || extractTabId(result)
  if (closedTabId) {
    useAppStore.getState().closeBrowserTab(closedTabId)
  }
  const activeTabId = result.match(/Active tab ID:\s*([^\n]+)/i)?.[1]?.trim()
  if (activeTabId) {
    useAppStore.getState().setActiveBrowserTab(activeTabId)
  }
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserActivateTab(call: ToolCall, workspacePath: string | null): Promise<ToolResult> {
  const tabId = call.arguments.tab_id as string
  const result = await window.api.tools.browserActivateTab(tabId)
  showBrowserUi()
  const existingTab = useAppStore.getState().browserTabs.find((tab) => tab.id === tabId)
  if (existingTab) {
    syncBrowserTab({
      id: tabId,
      url: existingTab.url,
      title: extractTitle(result) || existingTab.title
    })
  } else {
    useAppStore.getState().setActiveBrowserTab(tabId)
  }
  await appendBrowserHistory(workspacePath, existingTab?.url, extractTitle(result) || existingTab?.title)
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export async function executeBrowserCrop(call: ToolCall): Promise<ToolResult> {
  const x = call.arguments.x as number
  const y = call.arguments.y as number
  const width = call.arguments.width as number
  const height = call.arguments.height as number
  const tabId = (call.arguments.tab_id as string) || undefined
  const result = await window.api.tools.browserCrop(x, y, width, height, tabId)
  showBrowserUi()
  return { toolCallId: call.id, name: call.name, result, success: true }
}

export const BROWSER_TOOLS: Record<string, (call: ToolCall, ws: string | null) => Promise<ToolResult>> = {
  browser_navigate: (c, ws) => executeBrowserNavigate(c, ws),
  browser_screenshot: (c) => executeBrowserScreenshot(c),
  browser_click: (c) => executeBrowserClick(c),
  browser_type: (c) => executeBrowserType(c),
  browser_extract: (c) => executeBrowserExtract(c),
  browser_dom: (c) => executeBrowserDom(c),
  browser_new_tab: (c, ws) => executeBrowserNewTab(c, ws),
  browser_close_tab: (c) => executeBrowserCloseTab(c),
  browser_activate_tab: (c, ws) => executeBrowserActivateTab(c, ws),
  browser_crop: (c) => executeBrowserCrop(c)
}
