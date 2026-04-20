import { useEffect } from 'react'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { Sidebar, ChatPanel, BrowserPanel, SettingsModal } from '@/components/organisms'
import { RightSidebar } from '@/components/organisms/RightSidebar'
import { useAppStore } from '@/stores/appStore'
import type { Conversation } from '@/types'
import styles from './ChatLayout.module.css'

export function ChatLayout() {
  const browserVisible = useAppStore((s) => s.browserVisible)
  const rightSidebarVisible = useAppStore((s) => s.rightSidebarVisible)
  const initFirstConversation = useAppStore((s) => s.initFirstConversation)
  const customRootDir = useAppStore((s) => s.customRootDir)

  useEffect(() => {
    initFirstConversation()

    // Load conversations from disk and merge with localStorage
    // Disk wins for conversations that exist on both (handles localStorage being cleared)
    window.api?.loadConversations?.(customRootDir).then((diskConvs) => {
      if (!diskConvs || diskConvs.length === 0) return
      const store = useAppStore.getState()
      const existing = store.conversations
      const existingIds = new Set(existing.map((c) => c.id))

      // Find conversations on disk that are missing from localStorage
      const missing = (diskConvs as Conversation[]).filter((c) => c && c.id && !existingIds.has(c.id))

      // For conversations that exist in both, prefer disk version if updatedAt is newer
      const updated = existing.map((c) => {
        const diskVersion = (diskConvs as Conversation[]).find((d) => d.id === c.id)
        if (diskVersion && (diskVersion.updatedAt || 0) > (c.updatedAt || 0)) return diskVersion
        return c
      })

      if (missing.length > 0 || updated.some((c, i) => c !== existing[i])) {
        const merged = [...missing, ...updated].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        localStorage.setItem('acnoryx-conversations', JSON.stringify(merged))
        useAppStore.setState({ conversations: merged })
        // Set active to most recent if none selected
        if (!store.activeConversationId && merged.length > 0) {
          useAppStore.setState({ activeConversationId: merged[0].id })
        }
      }
    }).catch(() => { /* ignore — disk not yet available */ })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={styles.layout}>
      <Sidebar />
      <div className={styles.main}>
        <div className={styles.titlebarPad} />
        <PanelGroup direction="horizontal" className={styles.panels}>
          <Panel defaultSize={rightSidebarVisible ? 60 : 100} minSize={30}>
            <ChatPanel />
          </Panel>
          {rightSidebarVisible && (
            <>
              <PanelResizeHandle className={styles.resizeHandle} />
              <Panel defaultSize={40} minSize={20}>
                <RightSidebar />
              </Panel>
            </>
          )}
        </PanelGroup>
      </div>
      <SettingsModal />
    </div>
  )
}
