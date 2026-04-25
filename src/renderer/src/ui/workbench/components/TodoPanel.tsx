import { tLang } from '@/core/localize'
import type { AppSettings, SessionRecord } from '@shared/contracts'
import styles from '../WorkspaceApp.module.css'

export function TodoPanel({ session, language }: { session: SessionRecord | null; language: AppSettings['language'] }) {
  return (
    <div className={styles.todoPanel}>
      <div className={styles.panelHeader}>{tLang(language, 'Plan / Todo', 'Plan / Todo')}</div>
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
        <div className={styles.emptyHint}>{tLang(language, 'Chưa có plan active.', 'No active plan yet.')}</div>
      )}
    </div>
  )
}
