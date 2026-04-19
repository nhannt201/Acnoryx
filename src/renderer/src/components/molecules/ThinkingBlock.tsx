import { useState } from 'react'
import { ChevronDown, ChevronRight, Brain } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import styles from './ThinkingBlock.module.css'

interface ThinkingBlockProps {
  content: string
  duration?: number
  isThinking: boolean
}

export function ThinkingBlock({ content, duration, isThinking }: ThinkingBlockProps) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(isThinking)

  const label = isThinking
    ? t('chat.thinking')
    : t('chat.thinkingDone', { seconds: duration?.toFixed(1) || '0' })

  return (
    <div className={styles.wrapper}>
      <button className={styles.toggle} onClick={() => setExpanded(!expanded)}>
        {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <Brain size={14} className={styles.brainIcon} />
        <span className={styles.label}>{label}</span>
        {isThinking && <span className={styles.dot}>●</span>}
      </button>
      {expanded && (
        <div className={styles.content}>
          {content}
          {isThinking && <span className={styles.cursor}>▋</span>}
        </div>
      )}
    </div>
  )
}
