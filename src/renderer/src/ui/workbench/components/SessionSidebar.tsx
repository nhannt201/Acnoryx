import Lottie from 'lottie-react'
import { Plus, Settings2, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AppSettings, SessionSummary } from '@shared/contracts'
import { formatRelativeTimestamp } from '@/core/localize'
import logoLoading from '@/assets/lottie/logo-loading.json'
import styles from '../WorkspaceApp.module.css'

type SessionSidebarProps = {
  sessions: SessionSummary[]
  activeSessionId: string | null
  language: AppSettings['language']
  collapsed: boolean
  onCreate: () => void
  onSelect: (sessionId: string) => void
  onDelete: (sessionId: string) => void
  onOpenSettings: () => void
}

export function SessionSidebar({
  sessions,
  activeSessionId,
  language,
  collapsed,
  onCreate,
  onSelect,
  onDelete,
  onOpenSettings
}: SessionSidebarProps) {
  const { t } = useTranslation()
  const tr = (key: string) => t(key, { ns: 'settings.ui' })

  return (
    <aside className={`${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ''}`}>
      <div className={styles.sidebarTop}>
        <div className={styles.logoButton} style={{ cursor: 'default' }}>
          <span className={styles.logoMark}>
            <Lottie animationData={logoLoading} loop autoplay style={{ width: 18, height: 18 }} />
          </span>
          {!collapsed ? (
            <span className={styles.logoTextBlock}>
              <strong>{t('app.name', 'Acnoryx')}</strong>
              <small>{t('workbench.localAutopilot', 'Local autopilot')}</small>
            </span>
          ) : null}
        </div>
        <button className={styles.iconButton} onClick={onOpenSettings} type="button" title={t('settings.title', 'Settings')}>
          <Settings2 size={14} />
        </button>
      </div>
      <button className={styles.primaryButton} onClick={onCreate} type="button">
        <Plus size={14} />
        {!collapsed ? <span>{t('workbench.newSession', 'New session')}</span> : null}
      </button>
      <div className={styles.sessionList}>
        {sessions.map((session) => (
          <div
            key={session.id}
            className={`${styles.sessionItem} ${activeSessionId === session.id ? styles.sessionItemActive : ''}`}
          >
            <button
              className={styles.sessionItemMain}
              type="button"
              onClick={() => onSelect(session.id)}
              title={session.title}
            >
              {!collapsed ? (
                <>
                  <div className={styles.sessionItemTitle}>{session.title}</div>
                  <div className={styles.sessionItemMeta}>
                    <span>{formatRelativeTimestamp(session.updatedAt, language)}</span>
                    <span>{session.state}</span>
                  </div>
                </>
              ) : (
                <div className={styles.sessionItemCollapsedDot} />
              )}
            </button>
            {!collapsed ? (
              <button
                className={styles.sessionDeleteButton}
                type="button"
                onClick={() => onDelete(session.id)}
                title={tr('workbench.deleteSession')}
                aria-label={tr('workbench.deleteSession')}
              >
                <Trash2 size={12} />
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </aside>
  )
}

