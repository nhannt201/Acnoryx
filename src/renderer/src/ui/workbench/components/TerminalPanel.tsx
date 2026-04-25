import { Copy, LoaderCircle, Play, Terminal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AppSettings } from '@shared/contracts'
import { formatRelativeTimestamp } from '@/core/localize'
import { useWorkbenchStore } from '@/core/workbenchStore'
import styles from '../WorkspaceApp.module.css'

export function TerminalPanel({ language, workspacePath }: { language: AppSettings['language']; workspacePath: string | null }) {
  const { t } = useTranslation()
  const terminalEntries = useWorkbenchStore((state) => state.terminalEntries)
  const [command, setCommand] = useState('')
  const [running, setRunning] = useState(false)

  const runCommand = async () => {
    if (!workspacePath || !command.trim()) return
    const entryId = crypto.randomUUID()
    const createdAt = new Date().toISOString()
    useWorkbenchStore.setState((state) => ({
      terminalEntries: [
        {
          id: entryId,
          command: command.trim(),
          output: '',
          status: 'running',
          createdAt
        },
        ...state.terminalEntries
      ]
    }))

    setRunning(true)
    const result = await window.acnoryx.terminal.runCommand(workspacePath, command.trim())
    useWorkbenchStore.setState((state) => ({
      terminalEntries: state.terminalEntries.map((entry) =>
        entry.id === entryId
          ? {
              ...entry,
              output: result.output,
              status: result.success ? 'done' : 'failed'
            }
          : entry
      )
    }))
    setRunning(false)
    setCommand('')
  }

  return (
    <div className={styles.terminalPanel}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitle}>
          <Terminal size={14} />
          <span>{t('sidebar.terminal', 'Terminal')}</span>
        </div>
      </div>

      <div className={styles.terminalComposer}>
        <input
          className={styles.inlineInput}
          placeholder={tLang(language, 'Chạy lệnh trong working copy', 'Run a command in the working copy')}
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void runCommand()
          }}
        />
        <button className={styles.iconButton} onClick={() => void runCommand()} type="button" disabled={running || !workspacePath}>
          {running ? <LoaderCircle size={14} className={styles.spin} /> : <Play size={14} />}
        </button>
      </div>

      <div className={styles.terminalOutput}>
        {terminalEntries.length === 0 ? <div className={styles.emptyHint}>{tLang(language, 'Chưa có terminal run.', 'No terminal runs yet.')}</div> : null}
        {terminalEntries.map((entry) => (
          <div key={entry.id} className={styles.terminalEntry}>
            <div className={styles.terminalEntryHeader}>
              <div>
                <div className={styles.terminalCommand}>{entry.command}</div>
                <div className={styles.terminalMeta}>{formatRelativeTimestamp(entry.createdAt, language)} · {entry.status}</div>
              </div>
              <button className={styles.iconButton} type="button" onClick={() => void navigator.clipboard.writeText(entry.output || entry.command)}>
                <Copy size={14} />
              </button>
            </div>
            <pre className={styles.terminalText}>{entry.output || entry.status}</pre>
          </div>
        ))}
      </div>
    </div>
  )
}
