import { useState } from 'react'
import { X, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton, Input } from '@/components/atoms'
import { useAppStore } from '@/stores/appStore'
import styles from './BrowserPanel.module.css'

export function BrowserPanel() {
  const { t } = useTranslation()
  const browserTabs = useAppStore((s) => s.browserTabs)
  const activeBrowserTab = useAppStore((s) => s.activeBrowserTab)
  const closeBrowserTab = useAppStore((s) => s.closeBrowserTab)
  const setActiveBrowserTab = useAppStore((s) => s.setActiveBrowserTab)
  const addBrowserTab = useAppStore((s) => s.addBrowserTab)

  const [urlInput, setUrlInput] = useState('')

  const activeTab = browserTabs.find((t) => t.id === activeBrowserTab)

  const handleNavigate = () => {
    const url = urlInput.trim()
    if (!url) return

    const fullUrl = url.startsWith('http') ? url : `https://${url}`

    if (activeTab) {
      // Update existing tab
      const tabs = browserTabs.map((tab) =>
        tab.id === activeTab.id ? { ...tab, url: fullUrl } : tab
      )
      useAppStore.setState({ browserTabs: tabs })
    } else {
      addBrowserTab({ id: crypto.randomUUID(), url: fullUrl, title: url })
    }
    setUrlInput('')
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

  return (
    <div className={styles.panel}>
      <div className={styles.tabBar}>
        {browserTabs.map((tab) => (
          <div
            key={tab.id}
            className={`${styles.tab} ${tab.id === activeBrowserTab ? styles.activeTab : ''}`}
            onClick={() => setActiveBrowserTab(tab.id)}
          >
            <span className={styles.tabTitle}>{tab.title || tab.url}</span>
            <IconButton
              icon={<X />}
              size="sm"
              onClick={(e) => { e.stopPropagation(); closeBrowserTab(tab.id) }}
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
        {activeTab && (
          <webview
            src={activeTab.url}
            className={styles.webview}
            // @ts-expect-error webview is electron-specific
            allowpopups="true"
          />
        )}
      </div>
    </div>
  )
}
