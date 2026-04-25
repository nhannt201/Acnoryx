import { Copy, Globe, ImageIcon, Link2, LoaderCircle, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AppSettings, BrowserTabState, ElementPickRecord, HistoryMessageRecord, SessionRecord } from '@shared/contracts'
import { tLang } from '@/core/localize'
import { useWorkbenchStore } from '@/core/workbenchStore'
import styles from '../WorkspaceApp.module.css'

export function BrowserPanel({
  session,
  language,
  pickedElement,
  onPickSaved,
  onAttachElement,
  surfaceVisible
}: {
  session: SessionRecord | null
  language: AppSettings['language']
  pickedElement: ElementPickRecord | null
  onPickSaved: (pick: ElementPickRecord) => void
  onAttachElement: (pick: ElementPickRecord) => void
  surfaceVisible: boolean
}) {
  const browserTabs = useWorkbenchStore((state) => state.browserTabs)
  const activeBrowserTabId = useWorkbenchStore((state) => state.activeBrowserTabId)
  const setBrowserTabs = useWorkbenchStore((state) => state.setBrowserTabs)
  const setActiveBrowserTabId = useWorkbenchStore((state) => state.setActiveBrowserTabId)
  const [address, setAddress] = useState('')
  const [picking, setPicking] = useState(false)
  const hostRef = useRef<HTMLDivElement | null>(null)

  const activeTab = browserTabs.find((tab) => tab.id === activeBrowserTabId) || browserTabs[0]

  useEffect(() => {
    if (activeTab) setAddress(activeTab.url)
  }, [activeTab?.url])

  useEffect(() => {
    if (!session) return

    const syncState = async () => {
      const payload = await window.acnoryx.browser.getState(session.summary.id)
      const tabs = payload.tabs as BrowserTabState[]
      setBrowserTabs(tabs)
      if (!activeBrowserTabId && tabs[0]) {
        setActiveBrowserTabId(tabs[0].id)
      }
    }

    void syncState()
    const cleanup = window.acnoryx.browser.onStateChanged((payload) => {
      if (payload.sessionId === session.summary.id) {
        const tabs = payload.tabs as BrowserTabState[]
        setBrowserTabs(tabs)
        if (!activeBrowserTabId && tabs[0]) {
          setActiveBrowserTabId(tabs[0].id)
        }
      }
    })

    return cleanup
  }, [activeBrowserTabId, session, setActiveBrowserTabId, setBrowserTabs])

  useEffect(() => {
    if (!session || !activeTab || !surfaceVisible || !hostRef.current) {
      void window.acnoryx.browser.hideHost()
      return
    }

    const syncHost = () => {
      if (!hostRef.current) return
      const rect = hostRef.current.getBoundingClientRect()
      if (rect.width < 10 || rect.height < 10) return
      void window.acnoryx.browser.syncHost(session.summary.id, activeTab.id, {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      })
    }

    syncHost()
    const observer = new ResizeObserver(syncHost)
    observer.observe(hostRef.current)
    window.addEventListener('resize', syncHost)
    const timer = window.setTimeout(syncHost, 120)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncHost)
      window.clearTimeout(timer)
      void window.acnoryx.browser.hideHost()
    }
  }, [activeTab?.id, session?.summary.id, surfaceVisible])

  const navigate = async () => {
    if (!session || !address.trim()) return
    if (activeTab) {
      await window.acnoryx.browser.navigate(session.summary.id, activeTab.id, address.trim())
      return
    }
    const nextTab = await window.acnoryx.browser.openTab(session.summary.id, address.trim()) as BrowserTabState
    setActiveBrowserTabId(nextTab.id)
  }

  const attachPage = async () => {
    if (!session || !activeTab) return
    const page = await window.acnoryx.browser.attachPage(session.summary.id, activeTab.id)
    const message: HistoryMessageRecord = {
      id: crypto.randomUUID(),
      role: 'system',
      timestamp: new Date().toISOString(),
      content: `${tLang(language, 'Đã đính kèm trang', 'Attached page')}: ${page.url}\n${page.textPreview}`,
      attachments: [],
      language,
      relatedRunId: undefined
    }
    await window.acnoryx.sessions.appendMessage(session.summary.id, message, session.settingsSnapshot.workspaceRootPath)
    useWorkbenchStore.getState().upsertMessage(message)
  }

  const captureScreenshot = async (fullPage = false) => {
    if (!session || !activeTab) return
    const screenshotPath = await window.acnoryx.browser.screenshot(session.summary.id, activeTab.id, fullPage)
    const message: HistoryMessageRecord = {
      id: crypto.randomUUID(),
      role: 'system',
      timestamp: new Date().toISOString(),
      content: `${tLang(language, 'Đã chụp ảnh màn hình', 'Captured screenshot')}: ${screenshotPath}`,
      attachments: [],
      language,
      relatedRunId: undefined
    }
    await window.acnoryx.sessions.appendMessage(session.summary.id, message, session.settingsSnapshot.workspaceRootPath)
    useWorkbenchStore.getState().upsertMessage(message)
  }

  const pickLiveElement = async () => {
    if (!session || !activeTab) return
    setPicking(true)
    try {
      const pick = await window.acnoryx.browser.pickElement(
        session.summary.id,
        activeTab.id,
        session.settingsSnapshot.workspaceRootPath
      )
      onPickSaved(pick)
    } finally {
      setPicking(false)
    }
  }

  return (
    <div className={styles.browserPanel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitle}>
          <Globe size={14} />
          <span>{activeTab?.title || 'Browser'}</span>
        </div>
        <div className={styles.panelMeta}>{activeTab?.loading ? 'loading' : activeTab?.url || 'idle'}</div>
      </div>

      <div className={styles.browserToolbar}>
        <input
          className={styles.inlineInput}
          placeholder="https://"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void navigate()
          }}
        />
        <button className={styles.secondaryButton} type="button" onClick={() => void navigate()}>
          {tLang(language, 'Đi', 'Go')}
        </button>
        <button className={styles.iconButton} type="button" onClick={() => session && activeTab && void window.acnoryx.browser.back(session.summary.id, activeTab.id)} disabled={!activeTab?.canGoBack}>
          {tLang(language, 'Lùi', 'Back')}
        </button>
        <button className={styles.iconButton} type="button" onClick={() => session && activeTab && void window.acnoryx.browser.forward(session.summary.id, activeTab.id)} disabled={!activeTab?.canGoForward}>
          {tLang(language, 'Tới', 'Next')}
        </button>
        <button className={styles.iconButton} type="button" onClick={() => session && activeTab && void window.acnoryx.browser.reload(session.summary.id, activeTab.id)} disabled={!activeTab}>
          {tLang(language, 'Tải lại', 'Reload')}
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => void pickLiveElement()} disabled={!activeTab || picking}>
          <Search size={14} />
          <span>{picking ? tLang(language, 'Đang chọn...', 'Picking...') : tLang(language, 'Chọn phần tử', 'Pick element')}</span>
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => void captureScreenshot(false)} disabled={!activeTab}>
          <ImageIcon size={14} />
          <span>{tLang(language, 'Ảnh', 'Shot')}</span>
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => void captureScreenshot(true)} disabled={!activeTab}>
          <ImageIcon size={14} />
          <span>Full</span>
        </button>
        <button className={styles.secondaryButton} type="button" onClick={() => void attachPage()} disabled={!activeTab}>
          <Link2 size={14} />
          <span>{tLang(language, 'Đính kèm', 'Attach')}</span>
        </button>
      </div>

      <div className={styles.browserTabs}>
        {browserTabs.map((tab) => (
          <button
            key={tab.id}
            className={`${styles.browserTab} ${tab.id === activeTab?.id ? styles.browserTabActive : ''}`}
            type="button"
            onClick={() => setActiveBrowserTabId(tab.id)}
          >
            {tab.title || tab.url}
          </button>
        ))}
      </div>

      <div ref={hostRef} className={styles.browserViewport}>
        {!activeTab ? (
          <div className={styles.browserEmpty}>
            {tLang(language, 'Chưa có browser tab. Mở một URL để browser agent bắt đầu.', 'No browser tab yet. Open a URL to let the browser agent begin.')}
          </div>
        ) : !surfaceVisible ? (
          <div className={styles.browserPickHint}>{tLang(language, 'Browser tạm ẩn khi đang mở cài đặt.', 'Browser surface hidden while settings are open.')}</div>
        ) : (
          <div className={styles.browserHostHint}>
            <span>{activeTab.loading ? tLang(language, 'Đang tải trang live...', 'Loading live page...') : tLang(language, 'Live browser đã gắn vào panel này.', 'Live browser attached to this panel.')}</span>
            <span>{activeTab.url}</span>
          </div>
        )}
      </div>

      {activeTab ? (
        <div className={styles.browserDebugCard}>
          <div className={styles.browserDebugRow}>
            <span>URL</span>
            <strong>{activeTab.url}</strong>
          </div>
          <div className={styles.browserDebugRow}>
            <span>History</span>
            <strong>{(activeTab.historyIndex || 0) + 1}/{activeTab.historyCount || 1}</strong>
          </div>
          <div className={styles.browserDebugRow}>
            <span>Viewport</span>
            <strong>{activeTab.viewport ? `${activeTab.viewport.width}x${activeTab.viewport.height}` : '--'}</strong>
          </div>
          {activeTab.lastScreenshotPath ? (
            <div className={styles.browserDebugRow}>
              <span>Last shot</span>
              <button className={styles.secondaryButton} type="button" onClick={() => void window.acnoryx.system.openPath(activeTab.lastScreenshotPath!)}>
                Open
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {pickedElement ? (
        <div className={styles.pickCard}>
          <div className={styles.pickCardHeader}>
            <div className={styles.pickCardTitle}>{pickedElement.tagName} · {pickedElement.selector || pickedElement.xpath || 'unknown selector'}</div>
            <button className={styles.iconButton} type="button" onClick={() => void navigator.clipboard.writeText(pickedElement.selector || pickedElement.xpath || '')}>
              <Copy size={14} />
            </button>
          </div>
          <div className={styles.pickCardText}>{pickedElement.text || 'No text captured.'}</div>
          <div className={styles.artifactList}>
            <span className={styles.artifactChip}>{pickedElement.url}</span>
            {pickedElement.xpath ? <span className={styles.artifactChip}>{pickedElement.xpath}</span> : null}
            {Object.entries(pickedElement.attributes).map(([key, value]) => (
              <span key={key} className={styles.artifactChip}>{key}={value}</span>
            ))}
          </div>
          <div className={styles.pickCardActions}>
            <button className={styles.secondaryButton} type="button" onClick={() => onAttachElement(pickedElement)}>
              Attach to chat
            </button>
            {pickedElement.screenshotPath ? (
              <button className={styles.secondaryButton} type="button" onClick={() => void window.acnoryx.system.openPath(pickedElement.screenshotPath!)}>
                Open shot
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
