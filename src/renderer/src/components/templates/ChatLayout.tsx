import { useEffect } from 'react'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { Sidebar, ChatPanel, BrowserPanel, SettingsModal } from '@/components/organisms'
import { useAppStore } from '@/stores/appStore'
import styles from './ChatLayout.module.css'

export function ChatLayout() {
  const browserVisible = useAppStore((s) => s.browserVisible)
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
          <Panel defaultSize={browserVisible ? 50 : 100} minSize={30}>
            <ChatPanel />
          </Panel>
          {browserVisible && (
            <>
              <PanelResizeHandle className={styles.resizeHandle} />
              <Panel defaultSize={50} minSize={20}>
                <BrowserPanel />
              </Panel>
            </>
          )}
        </PanelGroup>
      </div>
      <SettingsModal />
    </div>
  )
}
