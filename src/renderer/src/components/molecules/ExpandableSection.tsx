import { useEffect, useId, useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Loader2 } from 'lucide-react'
import styles from './ExpandableSection.module.css'

type ExpandableSectionStatus = 'idle' | 'running' | 'done' | 'error'
type ExpandableSectionTone = 'neutral' | 'thinking' | 'execution'

interface ExpandableSectionProps {
  title: string
  description?: string
  status?: ExpandableSectionStatus
  tone?: ExpandableSectionTone
  icon?: ReactNode
  meta?: ReactNode
  defaultExpanded?: boolean
  autoExpandWhenRunning?: boolean
  autoCollapseWhenDone?: boolean
  children?: ReactNode
}

function StatusIcon({ status }: { status: ExpandableSectionStatus }) {
  switch (status) {
    case 'running':
      return <Loader2 size={14} className={`${styles.statusIcon} ${styles.spinning}`} />
    case 'done':
      return <CheckCircle2 size={14} className={`${styles.statusIcon} ${styles.statusDone}`} />
    case 'error':
      return <AlertCircle size={14} className={`${styles.statusIcon} ${styles.statusError}`} />
    default:
      return null
  }
}

export function ExpandableSection({
  title,
  description,
  status = 'idle',
  tone = 'neutral',
  icon,
  meta,
  defaultExpanded = false,
  autoExpandWhenRunning = false,
  autoCollapseWhenDone = false,
  children
}: ExpandableSectionProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const contentId = useId()
  const hasContent = children !== undefined && children !== null && children !== false

  useEffect(() => {
    if (!hasContent) return
    if (status === 'running' && autoExpandWhenRunning) {
      setExpanded(true)
      return
    }
    if ((status === 'done' || status === 'error') && autoCollapseWhenDone) {
      setExpanded(false)
    }
  }, [autoCollapseWhenDone, autoExpandWhenRunning, hasContent, status])

  const toggle = () => {
    if (!hasContent) return
    setExpanded((value) => !value)
  }

  return (
    <section className={`${styles.section} ${styles[`tone_${tone}`]} ${status !== 'idle' ? styles[`status_${status}`] : ''}`}>
      <button
        type="button"
        className={`${styles.header} ${!hasContent ? styles.headerStatic : ''}`}
        onClick={toggle}
        aria-expanded={hasContent ? expanded : undefined}
        aria-controls={hasContent ? contentId : undefined}
      >
        <span className={styles.chevron}>
          {hasContent ? (expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : null}
        </span>
        <span className={styles.leading}>
          {icon}
          <StatusIcon status={status} />
        </span>
        <span className={styles.copy}>
          <span className={styles.titleRow}>
            <span className={styles.title}>{title}</span>
            {meta ? <span className={styles.meta}>{meta}</span> : null}
          </span>
          {description ? <span className={styles.description}>{description}</span> : null}
        </span>
      </button>

      {hasContent && expanded && (
        <div id={contentId} className={styles.content}>
          {children}
        </div>
      )}
    </section>
  )
}