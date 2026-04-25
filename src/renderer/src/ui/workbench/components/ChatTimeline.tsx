import { formatRelativeTimestamp } from '@/core/localize'
import type { AppSettings, SessionRecord, StreamStep } from '@shared/contracts'
import { StepStream } from './StepStream'
import styles from '../WorkspaceApp.module.css'

export function ChatTimeline({ session, steps, language }: { session: SessionRecord | null; steps: StreamStep[]; language: AppSettings['language'] }) {
  return (
    <div className={styles.timeline}>
      {session?.history.map((message) => (
        <div key={message.id} className={`${styles.message} ${message.role === 'user' ? styles.messageUser : styles.messageAssistant}`}>
          <div className={styles.messageRole}>{message.role}</div>
          <div className={styles.messageBody}>{message.content}</div>
          <div className={styles.messageMeta}>{formatRelativeTimestamp(message.timestamp, language)}</div>
        </div>
      ))}
      {steps.length > 0 ? <StepStream steps={steps} language={language} /> : null}
    </div>
  )
}
