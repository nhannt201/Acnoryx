import { useEffect } from 'react'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { Sidebar, ChatPanel, BrowserPanel, SettingsModal } from '@/components/organisms'
import { RightSidebar } from '@/components/organisms/RightSidebar'
import { useAppStore } from '@/stores/appStore'
import styles from './ChatLayout.module.css'

export function ChatLayout() {
  const browserVisible = useAppStore((s) => s.browserVisible)
  const rightSidebarVisible = useAppStore((s) => s.rightSidebarVisible)
  const initFirstConversation = useAppStore((s) => s.initFirstConversation)

  useEffect(() => {
    initFirstConversation()
  }, [initFirstConversation])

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
