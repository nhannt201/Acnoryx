import { Brain } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ExpandableSection } from './ExpandableSection'
import styles from './ThinkingBlock.module.css'

interface ThinkingBlockProps {
  content: string
  duration?: number
  isThinking: boolean
}

export function ThinkingBlock({ content, duration, isThinking }: ThinkingBlockProps) {
  const { t } = useTranslation()

  const label = isThinking
    ? t('chat.thinking')
    : t('chat.thinkingDone', { seconds: duration?.toFixed(1) || '0' })

  return (
    <div className={styles.wrapper}>
      <ExpandableSection
        title={label}
        status={isThinking ? 'running' : 'done'}
        tone="thinking"
        defaultExpanded={isThinking || (content?.length || 0) < 220}
        autoExpandWhenRunning={true}
        autoCollapseWhenDone={isThinking}
        icon={<Brain size={14} className={styles.brainIcon} />}
      >
        <div className={styles.content}>
          {content}
          {isThinking ? <span className={styles.cursor}>▋</span> : null}
        </div>
      </ExpandableSection>
    </div>
  )
}
