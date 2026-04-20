import { useState, useRef, useEffect } from 'react'
import { X, Globe, ExternalLink, AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton, Input } from '@/components/atoms'
import { useAppStore } from '@/stores/appStore'
import { extractTabId, extractTitle, extractVisitedUrl } from '@/utils/browserState'
import styles from './BrowserPanel.module.css'

export function BrowserPanel() {
  const { t } = useTranslation()
  const browserTabs = useAppStore((s) => s.browserTabs)
  const activeBrowserTab = useAppStore((s) => s.activeBrowserTab)
  const closeBrowserTab = useAppStore((s) => s.closeBrowserTab)
  const setActiveBrowserTab = useAppStore((s) => s.setActiveBrowserTab)
  const upsertBrowserTab = useAppStore((s) => s.upsertBrowserTab)

  const [urlInput, setUrlInput] = useState('')
  const [failedUrls, setFailedUrls] = useState<Record<string, string>>({}) // tabId -> errorDesc
  const webviewRef = useRef<HTMLElement | null>(null)

  const activeTab = browserTabs.find((t) => t.id === activeBrowserTab)

  // Attach did-fail-load listener whenever activeTab changes
  useEffect(() => {
    const wv = webviewRef.current as any
    if (!wv || !activeTab) return

    const onFailLoad = (_event: any, errorCode: number, errorDesc: string, url: string) => {
      // ERR_ABORTED (-3) means page blocked embedding — silently redirect to external
      if (errorCode === -3) {
        window.open(url, '_blank', 'noopener')
        return
      }
      setFailedUrls((prev) => ({ ...prev, [activeTab.id]: errorDesc || `Error ${errorCode}` }))
    }

    wv.addEventListener('did-fail-load', onFailLoad)
    // Clear error when navigation starts again
    const onStart = () => setFailedUrls((prev) => { const n = { ...prev }; delete n[activeTab.id]; return n })
    wv.addEventListener('did-start-loading', onStart)

    return () => {
      wv.removeEventListener('did-fail-load', onFailLoad)
      wv.removeEventListener('did-start-loading', onStart)
    }
  }, [activeTab?.id, activeTab?.url])

  const handleNavigate = async () => {
    const url = urlInput.trim()
    if (!url) return

    const fullUrl = url.startsWith('http') ? url : `https://${url}`

    if (activeTab) {
      try {
        const result = await window.api.tools.browserNavigate(fullUrl, activeTab.id)
        const title = extractTitle(result)
        upsertBrowserTab({
          id: extractTabId(result) || activeTab.id,
          url: extractVisitedUrl(result) || fullUrl,
          title: title || activeTab.title || fullUrl
        })
      } catch {
        upsertBrowserTab({
          id: activeTab.id,
          url: fullUrl,
          title: activeTab.title || fullUrl
        })
      }
    } else {
      try {
        const result = await window.api.tools.browserNewTab(fullUrl)
        upsertBrowserTab({
          id: extractTabId(result) || crypto.randomUUID(),
          url: extractVisitedUrl(result) || fullUrl,
          title: extractTitle(result) || url
        })
      } catch {
        upsertBrowserTab({ id: crypto.randomUUID(), url: fullUrl, title: url })
      }
    }
    setUrlInput('')
  }

  const handleTabActivate = (tabId: string) => {
    setActiveBrowserTab(tabId)
    window.api.tools.browserActivateTab(tabId).catch(() => {})
  }

  const handleTabClose = (tabId: string) => {
    closeBrowserTab(tabId)
    window.api.tools.browserCloseTab(tabId).catch(() => {})
  }

  if (browserTabs.length === 0) {
    return (
      <div className={styles.panel}>
        <div className={styles.empty}>
          <Globe size={40} className={styles.emptyIcon} />
          <p className={styles.emptyText}>{t('browser.tab')}</p>
          <div className={styles.urlBar}>
            <Input
              placeholder={t('browser.placeholder')}
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleNavigate()}
            />
          </div>
        </div>
      </div>
    )
  }

  const activeTabError = activeTab ? failedUrls[activeTab.id] : undefined

  return (
    <div className={styles.panel}>
      <div className={styles.tabBar}>
        {browserTabs.map((tab) => (
          <div
            key={tab.id}
            className={`${styles.tab} ${tab.id === activeBrowserTab ? styles.activeTab : ''}`}
            onClick={() => handleTabActivate(tab.id)}
          >
            <span className={styles.tabTitle}>{tab.title || tab.url}</span>
            <IconButton
              icon={<X />}
              size="sm"
              onClick={(e) => { e.stopPropagation(); handleTabClose(tab.id) }}
              tooltip={t('browser.close')}
            />
          </div>
        ))}
      </div>

      <div className={styles.addressBar}>
        <Input
          placeholder={t('browser.placeholder')}
          value={urlInput || activeTab?.url || ''}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleNavigate()}
        />
      </div>

      <div className={styles.content}>
        {activeTab && !activeTabError && (
          <webview
            ref={webviewRef as any}
            src={activeTab.url}
            className={styles.webview}
            // @ts-expect-error webview is electron-specific
            allowpopups="true"
          />
        )}
        {activeTab && activeTabError && (
          <div className={styles.loadError}>
            <AlertTriangle size={28} className={styles.loadErrorIcon} />
            <p className={styles.loadErrorText}>{activeTabError}</p>
            <button
              className={styles.loadErrorBtn}
              onClick={() => window.open(activeTab.url, '_blank', 'noopener')}
            >
              <ExternalLink size={14} />
              {t('browser.openExternal', { defaultValue: 'Mở trong trình duyệt ngoài' })}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

