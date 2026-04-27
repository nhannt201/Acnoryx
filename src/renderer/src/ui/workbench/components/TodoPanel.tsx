import { useTranslation } from 'react-i18next'
import type { SessionRecord } from '@shared/contracts'
import styles from '../WorkspaceApp.module.css'

export function TodoPanel({ session }: { session: SessionRecord | null }) {
  const { t } = useTranslation()
  return (
    <div className={styles.todoPanel}>
      <div className={styles.panelHeader}>{t('plan.title', 'Plan / Todo')}</div>
      {session?.todos.length ? (
        session.todos.map((item) => (
          <div key={item.id} className={styles.todoItem}>
            <div className={styles.todoTitle}>{item.title}</div>
            <div className={styles.todoMeta}>
              <span>{item.ownerAgent}</span>
              <span>{item.status}</span>
            </div>
            {item.outputLinks.length ? (
              <div className={styles.artifactList}>
                {item.outputLinks.map((link) => (
                  <span key={link} className={styles.artifactChip}>{link}</span>
                ))}
              </div>
            ) : null}
          </div>
        ))
      ) : (
        <div className={styles.emptyHint}>{t('plan.noActivePlan', 'No active plan yet.')}</div>
      )}
    </div>
  )
}
}
