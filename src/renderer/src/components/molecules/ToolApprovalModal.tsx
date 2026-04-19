/**
 * ToolApprovalModal - Shows pending tool calls for user approval in "ask" mode.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck, ShieldAlert, Terminal, FileText, Trash2, FolderOpen } from 'lucide-react'
import { Button, Text } from '@/components/atoms'
import type { ToolCall } from '@/types'
import styles from './ToolApprovalModal.module.css'

interface Props {
  toolCalls: ToolCall[]
  onApprove: (ids: string[]) => void
  onDeny: () => void
}

const TOOL_ICONS: Record<string, typeof Terminal> = {
  read_file: FileText,
  write_file: FileText,
  update_file: FileText,
  delete_file: Trash2,
  list_directory: FolderOpen,
  search_files: FileText,
  run_command: Terminal
}

const DANGER_TOOLS = new Set(['delete_file', 'run_command'])

export function ToolApprovalModal({ toolCalls, onApprove, onDeny }: Props) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<Set<string>>(new Set(toolCalls.map((tc) => tc.id)))

  const toggleAll = () => {
    if (selected.size === toolCalls.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(toolCalls.map((tc) => tc.id)))
    }
  }

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <ShieldAlert size={20} className={styles.headerIcon} />
          <Text as="h3" size="md" weight="semibold">{t('tools.approvalTitle')}</Text>
        </div>

        <div className={styles.description}>
          <Text size="sm" color="secondary">{t('tools.approvalDesc')}</Text>
        </div>

        <div className={styles.list}>
          {toolCalls.map((tc) => {
            const Icon = TOOL_ICONS[tc.name] || Terminal
            const isDangerous = DANGER_TOOLS.has(tc.name)
            return (
              <label
                key={tc.id}
                className={`${styles.item} ${isDangerous ? styles.itemDanger : ''}`}
              >
                <input
                  type="checkbox"
                  checked={selected.has(tc.id)}
                  onChange={() => toggle(tc.id)}
                  className={styles.checkbox}
                />
                <Icon size={16} className={isDangerous ? styles.iconDanger : styles.icon} />
                <div className={styles.itemContent}>
                  <Text size="sm" weight="medium">{tc.name}</Text>
                  <Text size="xs" color="tertiary" className={styles.args}>
                    {JSON.stringify(tc.arguments).slice(0, 100)}
                  </Text>
                </div>
              </label>
            )
          })}
        </div>

        <div className={styles.actions}>
          <Button variant="ghost" size="sm" onClick={toggleAll}>
            {selected.size === toolCalls.length ? t('tools.deselectAll') : t('tools.selectAll')}
          </Button>
          <div className={styles.actionRight}>
            <Button variant="ghost" size="sm" onClick={onDeny}>
              {t('tools.deny')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onApprove(Array.from(selected))}
              disabled={selected.size === 0}
            >
              <ShieldCheck size={14} />
              {t('tools.approve')} ({selected.size})
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
