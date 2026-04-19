import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { useTranslation } from 'react-i18next'
import { Terminal, Globe, X, Trash2 } from 'lucide-react'
import { IconButton, Text } from '@/components/atoms'
import { BrowserPanel } from '@/components/organisms/BrowserPanel'
import { useAppStore } from '@/stores/appStore'
import type { TerminalEntry } from '@/types'
import styles from './RightSidebar.module.css'

export function RightSidebar() {
  const { t } = useTranslation()
  const browserVisible = useAppStore((s) => s.browserVisible)
  const terminalEntries = useAppStore((s) => s.terminalEntries)
  const clearTerminalEntries = useAppStore((s) => s.clearTerminalEntries)
  const setRightSidebarVisible = useAppStore((s) => s.setRightSidebarVisible)

  const hasBrowser = browserVisible
  const hasTerminal = terminalEntries.length > 0
  const showBoth = hasBrowser && hasTerminal

  return (
    <div className={styles.sidebar}>
      <div className={styles.header}>
        <Text size="xs" weight="medium" color="secondary">
          {hasBrowser && hasTerminal ? t('sidebar.tools') : hasBrowser ? t('browser.tab') : t('sidebar.terminal')}
        </Text>
        <IconButton
          icon={<X />}
          size="sm"
          onClick={() => setRightSidebarVisible(false)}
          tooltip={t('sidebar.close')}
        />
      </div>

      {showBoth ? (
        <PanelGroup direction="vertical" className={styles.panels}>
          <Panel defaultSize={60} minSize={20}>
            <BrowserPanel />
          </Panel>
          <PanelResizeHandle className={styles.resizeHandle} />
          <Panel defaultSize={40} minSize={15}>
            <TerminalPanel entries={terminalEntries} onClear={clearTerminalEntries} />
          </Panel>
        </PanelGroup>
      ) : hasBrowser ? (
        <BrowserPanel />
      ) : (
        <TerminalPanel entries={terminalEntries} onClear={clearTerminalEntries} />
      )}
    </div>
  )
}

function TerminalPanel({ entries, onClear }: { entries: TerminalEntry[]; onClear: () => void }) {
  const { t } = useTranslation()

  return (
    <div className={styles.terminalPanel}>
      <div className={styles.terminalHeader}>
        <Terminal size={12} />
        <Text size="xs" weight="medium">{t('sidebar.terminal')}</Text>
        <button className={styles.clearBtn} onClick={onClear} title={t('sidebar.clear')}>
          <Trash2 size={11} />
        </button>
      </div>
      <div className={styles.terminalOutput}>
        {entries.map((entry) => (
          <div key={entry.id} className={styles.terminalEntry}>
            <div className={styles.terminalCommand}>
              <span className={styles.prompt}>$</span> {entry.command}
            </div>
            <pre className={styles.terminalResult}>{entry.output}</pre>
          </div>
        ))}
        {entries.length === 0 && (
          <div className={styles.terminalEmpty}>
            <Text size="xs" color="tertiary">{t('sidebar.noOutput')}</Text>
          </div>
        )}
      </div>
    </div>
  )
}
