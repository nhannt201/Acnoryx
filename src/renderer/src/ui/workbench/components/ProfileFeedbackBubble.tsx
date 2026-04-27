import { Bot, BrainCircuit } from 'lucide-react'
import type { AppSettings } from '@shared/contracts'
import { useTranslation } from 'react-i18next'
import styles from './ProfileFeedbackBubble.module.css'

type FeedbackItem = {
  profileId: string
  agreed: boolean
}

export function ProfileFeedbackBubble({
  profiles,
  language
}: {
  profiles: { id: string; label: string }[]
  language: AppSettings['language']
}) {
  const { t } = useTranslation()
  return (
    <div className={styles.feedbackContainer}>
      {/* Human supervisor */}
      <div className={`${styles.profileNode} ${styles.human}`}>
        <Bot size={20} />
        <span className={styles.nodeName}>{t('profile.humanSupervisor', 'Human Supervisor')}</span>
      </div>

      {/* Profile nodes */}
      {profiles.map((profile) => (
        <div key={profile.id} className={`${styles.profileNode} ${styles.profile}`}>
          <BrainCircuit size={20} />
          <span className={styles.nodeName}>{profile.label}</span>
        </div>
      ))}

      {/* Feedback connectors */}
      {profiles.map((profile) => (
        <div key={`feedback-${profile.id}`} className={styles.feedbackRow}>
          <div className={`${styles.feedbackBubble} ${styles.agreed}`}>
            {t('profile.agreed', '✓ Agreed')}
          </div>
        </div>
      ))}

      {/* Consensus line */}
      <div className={styles.consensusLine}>
        {profiles.map((profile, i) => (
          <span key={`consensus-${profile.id}`} className={`${styles.consensusDot} ${i === 0 ? styles.first : ''} ${i === profiles.length - 1 ? styles.last : ''}`}>
            {t('profile.agreed', '✓')}
          </span>
        ))}
      </div>
    </div>
  )
}
