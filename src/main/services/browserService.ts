import { BrowserView, app, type BrowserWindow } from 'electron'
import { randomUUID } from 'crypto'
import { join } from 'path'
import { readFile } from 'fs/promises'
import { chromium, type Browser, type Page } from 'playwright'
import type {
  BrowserHostBounds,
  BrowserPageAttachment,
  BrowserTabState,
  ElementPickRecord
} from '@shared/contracts'
import { sessionStore } from './sessionStore'

type TabRecord = {
  sessionId: string
  view: BrowserView
  state: BrowserTabState
  markerUrl: string
  page?: Page
  history: string[]
  historyIndex: number
}

const REMOTE_DEBUGGING_PORT = 9333
const DEFAULT_VIEWPORT = { width: 1280, height: 800 }
const PICKER_SCRIPT = String.raw`
(() => {
  const existing = window.__acnoryxPickerCleanup;
  if (existing) existing();

  const buildSelector = (element) => {
    if (!element) return '';
    if (element.id) return '#' + CSS.escape(element.id);
    const testId = element.getAttribute('data-testid');
    if (testId) return '[data-testid="' + testId.replace(/"/g, '\\"') + '"]';
    const name = element.getAttribute('name');
    if (name) return element.tagName.toLowerCase() + '[name="' + name.replace(/"/g, '\\"') + '"]';
    const classes = [...element.classList].slice(0, 3).map((item) => '.' + CSS.escape(item)).join('');
    if (classes) return element.tagName.toLowerCase() + classes;
    const segments = [];
    let current = element;
    while (current && current.nodeType === Node.ELEMENT_NODE && segments.length < 5) {
      let part = current.tagName.toLowerCase();
      const siblings = current.parentElement ? [...current.parentElement.children].filter((entry) => entry.tagName === current.tagName) : [];
      if (siblings.length > 1) {
        part += ':nth-of-type(' + (siblings.indexOf(current) + 1) + ')';
      }
      segments.unshift(part);
      current = current.parentElement;
    }
    return segments.join(' > ');
  };

  const buildXPath = (element) => {
    if (!element) return '';
    const parts = [];
    let current = element;
    while (current && current.nodeType === Node.ELEMENT_NODE) {
      let index = 1;
      let sibling = current.previousElementSibling;
      while (sibling) {
        if (sibling.tagName === current.tagName) index += 1;
        sibling = sibling.previousElementSibling;
      }
      parts.unshift(current.tagName.toLowerCase() + '[' + index + ']');
      current = current.parentElement;
    }
    return '/' + parts.join('/');
  };

  const collectAttributes = (element) => {
    const names = ['id', 'class', 'name', 'type', 'role', 'href', 'src', 'value', 'placeholder', 'aria-label', 'data-testid'];
    const output = {};
    for (const name of names) {
      const value = element.getAttribute(name);
      if (value) output[name] = value.slice(0, 240);
    }
    return output;
  };

  const overlay = document.createElement('div');
  overlay.id = '__acnoryx_picker_overlay';
  overlay.style.position = 'fixed';
  overlay.style.zIndex = '2147483647';
  overlay.style.pointerEvents = 'none';
  overlay.style.border = '2px solid rgba(15, 23, 42, 0.95)';
  overlay.style.background = 'rgba(15, 23, 42, 0.08)';
  overlay.style.boxSizing = 'border-box';
  overlay.style.display = 'none';
  document.documentElement.appendChild(overlay);

  const moveOverlay = (element) => {
    if (!element) {
      overlay.style.display = 'none';
      return;
    }
    const rect = element.getBoundingClientRect();
    overlay.style.display = 'block';
    overlay.style.left = rect.left + 'px';
    overlay.style.top = rect.top + 'px';
    overlay.style.width = rect.width + 'px';
    overlay.style.height = rect.height + 'px';
  };

  const cleanup = () => {
    window.removeEventListener('mousemove', handleMove, true);
    window.removeEventListener('click', handleClick, true);
    overlay.remove();
    delete window.__acnoryxPickerCleanup;
  };

  const handleMove = (event) => {
    moveOverlay(document.elementFromPoint(event.clientX, event.clientY));
  };

  const handleClick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const element = document.elementFromPoint(event.clientX, event.clientY);
    if (!element) {
      cleanup();
      return;
    }
    const rect = element.getBoundingClientRect();
    const payload = {
      selector: buildSelector(element),
      xpath: buildXPath(element),
      text: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 300),
      tagName: element.tagName.toLowerCase(),
      attributes: collectAttributes(element),
      boundingBox: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height
      },
      url: location.href
    };
    cleanup();
    return payload;
  };

  window.__acnoryxPickerCleanup = cleanup;
  window.addEventListener('mousemove', handleMove, true);
  window.addEventListener('click', handleClick, true);

  return new Promise((resolve) => {
    const wrappedClick = (event) => {
      const result = handleClick(event);
      if (result) resolve(result);
      window.removeEventListener('click', wrappedClick, true);
    };
    window.addEventListener('click', wrappedClick, true);
  });
})()
`

class BrowserService {
  private mainWindow: BrowserWindow | null = null
  private tabsBySession = new Map<string, TabRecord[]>()
  private visibleSessionId: string | null = null
  private visibleTabId: string | null = null
  private playwrightBrowserPromise: Promise<Browser | null> | null = null

  subscribe(mainWindow: BrowserWindow): void {
    this.mainWindow = mainWindow
  }

  unsubscribe(mainWindow: BrowserWindow): void {
    if (this.mainWindow !== mainWindow) return
    this.hideHost()
    this.mainWindow = null
  }

  async getTabs(sessionId: string): Promise<BrowserTabState[]> {
    return this.getOrderedStates(sessionId)
  }

  async openTab(sessionId: string, url: string): Promise<BrowserTabState> {
    const tab = await this.createTab(sessionId)
    await this.navigate(sessionId, tab.state.id, url)
    return this.getTabOrThrow(sessionId, tab.state.id).state
  }

  async navigate(sessionId: string, tabId: string, url: string): Promise<BrowserTabState> {
    const record = this.getTabOrThrow(sessionId, tabId)
    await this.attachPlaywrightPage(record)
    const nextUrl = this.normalizeUrl(url)
    await this.setActiveTab(sessionId, tabId)

    try {
      if (record.page) {
        await record.page.goto(nextUrl, { waitUntil: 'domcontentloaded' })
      } else {
        await record.view.webContents.loadURL(nextUrl)
      }
    } catch {
      await record.view.webContents.loadURL(nextUrl)
    }

    await this.refreshState(record)
    return record.state
  }

  async back(sessionId: string, tabId: string): Promise<BrowserTabState> {
    const record = this.getTabOrThrow(sessionId, tabId)
    await this.setActiveTab(sessionId, tabId)
    if (record.page) {
      try {
        await record.page.goBack({ waitUntil: 'domcontentloaded' })
      } catch {
        if (record.view.webContents.canGoBack()) record.view.webContents.goBack()
      }
    } else if (record.view.webContents.canGoBack()) {
      record.view.webContents.goBack()
    }
    await this.waitForNavigationIdle(record)
    await this.refreshState(record)
    return record.state
  }

  async forward(sessionId: string, tabId: string): Promise<BrowserTabState> {
    const record = this.getTabOrThrow(sessionId, tabId)
    await this.setActiveTab(sessionId, tabId)
    if (record.page) {
      try {
        await record.page.goForward({ waitUntil: 'domcontentloaded' })
      } catch {
        if (record.view.webContents.canGoForward()) record.view.webContents.goForward()
      }
    } else if (record.view.webContents.canGoForward()) {
      record.view.webContents.goForward()
    }
    await this.waitForNavigationIdle(record)
    await this.refreshState(record)
    return record.state
  }

  async reload(sessionId: string, tabId: string): Promise<BrowserTabState> {
    const record = this.getTabOrThrow(sessionId, tabId)
    await this.setActiveTab(sessionId, tabId)
    if (record.page) {
      try {
        await record.page.reload({ waitUntil: 'domcontentloaded' })
      } catch {
        await new Promise<void>((resolve) => {
          const done = () => {
            record.view.webContents.removeListener('did-stop-loading', done)
            resolve()
          }
          record.view.webContents.on('did-stop-loading', done)
          record.view.webContents.reload()
        })
      }
    } else {
      await new Promise<void>((resolve) => {
        const done = () => {
          record.view.webContents.removeListener('did-stop-loading', done)
          resolve()
        }
        record.view.webContents.on('did-stop-loading', done)
        record.view.webContents.reload()
      })
    }
    await this.waitForNavigationIdle(record)
    await this.refreshState(record)
    return record.state
  }

  async closeTab(sessionId: string, tabId: string): Promise<void> {
    const tabs = this.tabsBySession.get(sessionId) || []
    const index = tabs.findIndex((tab) => tab.state.id === tabId)
    if (index < 0) return

    const [removed] = tabs.splice(index, 1)
    removed.view.webContents.removeAllListeners()
    removed.view.webContents.close({ waitForBeforeUnload: false })

    if (this.visibleSessionId === sessionId && this.visibleTabId === tabId) {
      this.hideHost()
      const next = tabs[0]
      if (next) {
        await this.setActiveTab(sessionId, next.state.id)
      }
    }

    this.tabsBySession.set(sessionId, tabs)
    await this.persistAndEmit(sessionId)
  }

  async syncHost(sessionId: string, tabId: string, bounds: BrowserHostBounds): Promise<void> {
    const record = this.getTabOrThrow(sessionId, tabId)
    if (!this.mainWindow) return
    await this.setActiveTab(sessionId, tabId)

    const view = record.view
    this.mainWindow.setBrowserView(view)
    view.setBounds(bounds)
    record.state.viewport = { width: bounds.width, height: bounds.height }
    record.state.updatedAt = new Date().toISOString()
    this.visibleSessionId = sessionId
    this.visibleTabId = tabId
    await this.persistAndEmit(sessionId)
  }

  hideHost(): void {
    if (!this.mainWindow) return
    ;(this.mainWindow as BrowserWindow & { setBrowserView(view: BrowserView | null): void }).setBrowserView(null)
    this.visibleSessionId = null
    this.visibleTabId = null
  }

  async screenshot(sessionId: string, tabId: string, fullPage: boolean): Promise<string> {
    const record = this.getTabOrThrow(sessionId, tabId)
    await this.attachPlaywrightPage(record)

    let buffer: Buffer
    if (fullPage && record.page) {
      const tmpPath = join(app.getPath('temp'), `acnoryx-${tabId}-${Date.now()}.png`)
      await record.page.screenshot({ path: tmpPath, fullPage: true })
      buffer = await readFile(tmpPath)
    } else {
      const image = await record.view.webContents.capturePage()
      buffer = image.toPNG()
    }

    const path = await sessionStore.saveArtifact(
      sessionId,
      'screenshots',
      `${tabId}-${fullPage ? 'full' : 'viewport'}-${Date.now()}.png`,
      buffer
    )
    record.state.lastScreenshotPath = path
    await this.persistAndEmit(sessionId)
    return path
  }

  async attachCurrentPage(sessionId: string, tabId: string): Promise<BrowserPageAttachment> {
    const record = this.getTabOrThrow(sessionId, tabId)
    const [textPreview, html, screenshotPath] = await Promise.all([
      this.extractText(tabId),
      record.view.webContents.executeJavaScript('document.documentElement.outerHTML'),
      this.screenshot(sessionId, tabId, false)
    ])

    const htmlPath = await sessionStore.saveArtifact(
      sessionId,
      'generated',
      `${tabId}-${Date.now()}.html`,
      String(html)
    )

    return {
      title: record.state.title,
      url: record.state.url,
      textPreview: textPreview.slice(0, 1200),
      htmlPath,
      screenshotPath
    }
  }

  async extractText(tabId: string): Promise<string> {
    const record = this.findTabById(tabId)
    if (!record) throw new Error(`Unknown browser tab: ${tabId}`)
    const value = await record.view.webContents.executeJavaScript(
      'document.body ? (document.body.innerText || "").replace(/\\s+/g, " ").trim() : ""'
    )
    return String(value || '')
  }

  async click(tabId: string, selector: string): Promise<void> {
    const record = this.findTabById(tabId)
    if (!record) throw new Error(`Unknown browser tab: ${tabId}`)
    await this.attachPlaywrightPage(record)
    if (record.page) {
      await record.page.click(selector)
      return
    }
    await record.view.webContents.executeJavaScript(`
      (() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!element) throw new Error('Element not found');
        element.click();
      })()
    `)
  }

  async type(tabId: string, selector: string, text: string): Promise<void> {
    const record = this.findTabById(tabId)
    if (!record) throw new Error(`Unknown browser tab: ${tabId}`)
    await this.attachPlaywrightPage(record)
    if (record.page) {
      await record.page.fill(selector, text)
      return
    }
    await record.view.webContents.executeJavaScript(`
      (() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!element) throw new Error('Element not found');
        if ('focus' in element) element.focus();
        if ('value' in element) element.value = ${JSON.stringify(text)};
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
      })()
    `)
  }

  async pickElement(sessionId: string, tabId: string): Promise<ElementPickRecord> {
    const record = this.getTabOrThrow(sessionId, tabId)
    const payload = await record.view.webContents.executeJavaScript(PICKER_SCRIPT) as Omit<ElementPickRecord, 'id' | 'createdAt' | 'sessionId' | 'screenshotPath'>
    const screenshotPath = await this.captureElementScreenshot(sessionId, record, payload.boundingBox)
    return {
      id: randomUUID(),
      sessionId,
      url: payload.url,
      selector: payload.selector,
      xpath: payload.xpath,
      text: payload.text,
      tagName: payload.tagName,
      attributes: payload.attributes,
      boundingBox: payload.boundingBox,
      screenshotPath,
      createdAt: new Date().toISOString()
    }
  }

  async pickElementAt(
    sessionId: string,
    tabId: string,
    point: { x: number; y: number; renderedWidth: number; renderedHeight: number }
  ): Promise<ElementPickRecord> {
    const record = this.getTabOrThrow(sessionId, tabId)
    const viewport = record.state.viewport || DEFAULT_VIEWPORT
    const scaledX = Math.round((point.x / Math.max(point.renderedWidth, 1)) * viewport.width)
    const scaledY = Math.round((point.y / Math.max(point.renderedHeight, 1)) * viewport.height)
    const payload = await record.view.webContents.executeJavaScript(`
      (() => {
        const element = document.elementFromPoint(${scaledX}, ${scaledY});
        if (!element) throw new Error('No element found at point');
        const rect = element.getBoundingClientRect();
        const attrs = {};
        for (const name of ['id', 'class', 'name', 'type', 'role', 'href', 'src', 'aria-label', 'data-testid']) {
          const value = element.getAttribute(name);
          if (value) attrs[name] = value.slice(0, 240);
        }
        return {
          selector: element.id ? '#' + CSS.escape(element.id) : element.tagName.toLowerCase(),
          xpath: '',
          text: (element.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 300),
          tagName: element.tagName.toLowerCase(),
          attributes: attrs,
          boundingBox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          url: location.href
        };
      })()
    `) as Omit<ElementPickRecord, 'id' | 'createdAt' | 'sessionId' | 'screenshotPath'>
    const screenshotPath = await this.captureElementScreenshot(sessionId, record, payload.boundingBox)
    return {
      id: randomUUID(),
      sessionId,
      url: payload.url,
      selector: payload.selector,
      xpath: payload.xpath,
      text: payload.text,
      tagName: payload.tagName,
      attributes: payload.attributes,
      boundingBox: payload.boundingBox,
      screenshotPath,
      createdAt: new Date().toISOString()
    }
  }

  private async createTab(sessionId: string): Promise<TabRecord> {
    const tabId = randomUUID()
    const partition = `persist:acnoryx-${sessionId}`
    const markerUrl = `data:text/html;charset=utf-8,ACNORYX_TAB_${tabId}`
    const view = new BrowserView({
      webPreferences: {
        partition,
        sandbox: false
      }
    })

    const record: TabRecord = {
      sessionId,
      view,
      markerUrl,
      history: [markerUrl],
      historyIndex: 0,
      state: {
        id: tabId,
        url: 'about:blank',
        title: 'New tab',
        loading: false,
        canGoBack: false,
        canGoForward: false,
        historyIndex: 0,
        historyCount: 1,
        viewport: { ...DEFAULT_VIEWPORT },
        updatedAt: new Date().toISOString()
      }
    }

    this.registerViewListeners(record)
    const tabs = this.tabsBySession.get(sessionId) || []
    this.tabsBySession.set(sessionId, [record, ...tabs])
    await view.webContents.loadURL(markerUrl)
    await this.attachPlaywrightPage(record)
    await this.persistAndEmit(sessionId)
    return record
  }

  private registerViewListeners(record: TabRecord): void {
    const wc = record.view.webContents

    wc.on('did-start-loading', () => {
      record.state.loading = true
      record.state.updatedAt = new Date().toISOString()
      void this.persistAndEmit(record.sessionId)
    })

    const sync = () => {
      void this.refreshState(record)
    }

    wc.on('did-stop-loading', sync)
    wc.on('page-title-updated', (_event, title) => {
      record.state.title = title || record.state.title
      record.state.updatedAt = new Date().toISOString()
      void this.persistAndEmit(record.sessionId)
    })
    wc.on('did-navigate', (_event, url) => {
      this.pushHistory(record, url)
      void this.refreshState(record)
    })
    wc.on('did-navigate-in-page', (_event, url) => {
      this.pushHistory(record, url)
      void this.refreshState(record)
    })
  }

  private async refreshState(record: TabRecord): Promise<void> {
    const wc = record.view.webContents
    record.state = {
      ...record.state,
      url: wc.getURL() || record.state.url,
      title: wc.getTitle() || record.state.title || 'Browser',
      loading: wc.isLoading(),
      canGoBack: wc.canGoBack(),
      canGoForward: wc.canGoForward(),
      historyIndex: record.historyIndex,
      historyCount: record.history.length,
      updatedAt: new Date().toISOString()
    }
    await this.persistAndEmit(record.sessionId)
  }

  private pushHistory(record: TabRecord, url: string): void {
    if (!url || url === record.markerUrl) return
    const prev = record.history[record.historyIndex - 1]
    const next = record.history[record.historyIndex + 1]
    if (prev === url) {
      record.historyIndex -= 1
      return
    }
    if (next === url) {
      record.historyIndex += 1
      return
    }
    const trimmed = record.history.slice(0, record.historyIndex + 1)
    trimmed.push(url)
    record.history = trimmed.slice(-60)
    record.historyIndex = record.history.length - 1
  }

  private async persistAndEmit(sessionId: string): Promise<void> {
    const tabs = this.getOrderedStates(sessionId)
    await sessionStore.saveBrowserTabs(sessionId, tabs)
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('acnoryx:browser-state', { sessionId, tabs })
    }
  }

  private getOrderedStates(sessionId: string): BrowserTabState[] {
    const tabs = this.tabsBySession.get(sessionId) || []
    const activeId = this.visibleSessionId === sessionId ? this.visibleTabId : tabs[0]?.state.id
    return [...tabs]
      .sort((left, right) => {
        if (left.state.id === activeId) return -1
        if (right.state.id === activeId) return 1
        return 0
      })
      .map((tab) => ({ ...tab.state }))
  }

  private async setActiveTab(sessionId: string, tabId: string): Promise<void> {
    const tabs = this.tabsBySession.get(sessionId) || []
    const index = tabs.findIndex((tab) => tab.state.id === tabId)
    if (index <= 0) return
    const [record] = tabs.splice(index, 1)
    tabs.unshift(record)
    this.tabsBySession.set(sessionId, tabs)
    if (this.visibleSessionId === sessionId) {
      this.visibleTabId = tabId
    }
    await this.persistAndEmit(sessionId)
  }

  private getTabOrThrow(sessionId: string, tabId: string): TabRecord {
    const record = (this.tabsBySession.get(sessionId) || []).find((tab) => tab.state.id === tabId)
    if (!record) throw new Error(`Unknown browser tab: ${tabId}`)
    return record
  }

  private findTabById(tabId: string): TabRecord | undefined {
    for (const tabs of this.tabsBySession.values()) {
      const match = tabs.find((tab) => tab.state.id === tabId)
      if (match) return match
    }
    return undefined
  }

  private normalizeUrl(url: string): string {
    if (/^[a-zA-Z]+:\/\//.test(url)) return url
    return `https://${url}`
  }

  private async waitForNavigationIdle(record: TabRecord): Promise<void> {
    if (!record.view.webContents.isLoading()) return
    await new Promise<void>((resolve) => {
      const done = () => {
        record.view.webContents.removeListener('did-stop-loading', done)
        resolve()
      }
      record.view.webContents.on('did-stop-loading', done)
    })
  }

  private async captureElementScreenshot(
    sessionId: string,
    record: TabRecord,
    box: { x: number; y: number; width: number; height: number }
  ): Promise<string | undefined> {
    const image = await record.view.webContents.capturePage({
      x: Math.max(0, Math.floor(box.x)),
      y: Math.max(0, Math.floor(box.y)),
      width: Math.max(1, Math.ceil(box.width)),
      height: Math.max(1, Math.ceil(box.height))
    })
    const png = image.toPNG()
    return await sessionStore.saveArtifact(
      sessionId,
      'screenshots',
      `${record.state.id}-element-${Date.now()}.png`,
      png
    )
  }

  private async attachPlaywrightPage(record: TabRecord): Promise<Page | undefined> {
    if (record.page) return record.page
    const browser = await this.ensurePlaywrightBrowser()
    if (!browser) return undefined

    for (let attempt = 0; attempt < 20; attempt += 1) {
      for (const context of browser.contexts()) {
        for (const page of context.pages()) {
          const pageUrl = page.url()
          if (pageUrl === record.markerUrl || pageUrl === record.state.url) {
            record.page = page
            return page
          }
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 200))
    }

    return undefined
  }

  private async ensurePlaywrightBrowser(): Promise<Browser | null> {
    if (!this.playwrightBrowserPromise) {
      this.playwrightBrowserPromise = chromium
        .connectOverCDP(`http://127.0.0.1:${REMOTE_DEBUGGING_PORT}`)
        .catch(() => null)
    }
    return await this.playwrightBrowserPromise
  }
}

export const browserService = new BrowserService()
