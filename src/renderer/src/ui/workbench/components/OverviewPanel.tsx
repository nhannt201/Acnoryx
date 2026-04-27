import { Bot } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AppSettings, ModelCapability, OrchestrationCase, SessionRecord } from '@shared/contracts'
import { MAIN_PROFILE_DEFINITIONS } from '@shared/contracts'
import { validateModelCapability } from '@shared/modelRegistry'
import { tLang } from '@/core/localize'
import { ProfileFeedbackBubble } from './ProfileFeedbackBubble'
import styles from '../WorkspaceApp.module.css'

function lifecycleLabel(language: AppSettings['language'], lifecycle: string): string {
  return tLang(language, 'lifecycle.' + lifecycle)
}

type OverviewPanelProps = {
  session: SessionRecord | null
  caseState: OrchestrationCase | null
  capability: ModelCapability | null
  language: AppSettings['language']
}

export function OverviewPanel({ session, caseState, capability, language }: OverviewPanelProps) {
  const { t } = useTranslation()
  const validation = capability ? validateModelCapability(capability) : null
  const consensus = caseState?.consensus
  const activeWorkers = caseState?.workers.filter((worker) =>
    ['assigned', 'running', 'waiting', 'blocked'].includes(worker.lifecycle)
  ) || []

  // Build profile list for feedback bubbles
  const profiles = MAIN_PROFILE_DEFINITIONS.map((p) => ({
    id: p.id,
    label: session?.settingsSnapshot.profileDisplayNames[p.id] || p.defaultLabel
  }))

  return (
    <div className={styles.overviewCard}>
      <div className={styles.overviewRowCompact}>
        <div className={styles.overviewTitle}>
          <Bot size={14} />
          <span>{t('overview.human', 'Human')}</span>
        </div>
        <div className={styles.overviewPill}>{caseState?.state || session?.summary.state || 'idle'}</div>
      </div>

      <div className={styles.profileRail}>
        {MAIN_PROFILE_DEFINITIONS.map((profile) => {
          const assessment = consensus?.assessments.find((item) => item.profileId === profile.id)
          const label = session?.settingsSnapshot.profileDisplayNames[profile.id] || profile.defaultLabel
          return (
            <div key={profile.id} className={styles.profileChip}>
              <div className={styles.profileChipHeader}>
                <span>{label}</span>
                <strong>{assessment ? `${Math.round(assessment.confidence * 100)}%` : '--'}</strong>
              </div>
            <div className={styles.profileChipMeta}>
                {assessment
                  ? (assessment.agreed
                    ? tLang(language, 'assessment.agreed', 'Agreed')
                    : tLang(language, 'assessment.review', 'Review needed'))
                  : profile.style}
              </div>
            </div>
          )
        })}
      </div>

      <div className={styles.overviewMetrics}>
        <div>
          <div className={styles.overviewLabel}>{tLang(language, 'overview.consensus', 'Consensus')}</div>
          <div className={styles.overviewValue}>{consensus ? `${consensus.agreed}/${consensus.total}` : '0/4'}</div>
        </div>
        <div>
          <div className={styles.overviewLabel}>{tLang(language, 'overview.model', 'Model')}</div>
          <div className={styles.overviewValue}>{capability?.displayName || '--'}</div>
        </div>
        <div>
          <div className={styles.overviewLabel}>{tLang(language, 'overview.budget', 'Budget')}</div>
          <div className={styles.overviewValue}>{caseState?.contextDecision?.state || '--'}</div>
        </div>
      </div>

      <div className={styles.contextSummary}>
        <div className={styles.overviewLabel}>{tLang(language, 'overview.activeWorkers', 'Active workers')}</div>
        <div className={styles.attachmentRow}>
          {activeWorkers.length === 0 ? <span className={styles.attachmentChip}>{tLang(language, 'overview.none', 'None')}</span> : null}
          {activeWorkers.map((worker) => (
            <span key={worker.id} className={styles.attachmentChip}>
              {`${worker.label} · ${lifecycleLabel(language, worker.lifecycle)}`}
            </span>
          ))}
        </div>
      </div>

      {/* Profile feedback bubbles */}
      <div className={styles.feedbackSection}>
        <ProfileFeedbackBubble profiles={profiles} language={language} />
      </div>

      {caseState?.contextPack ? (
        <div className={styles.validationBox}>
          <div className={styles.validationLine}>
            pack: {caseState.contextPack.mode} · latest {caseState.contextPack.latestMessageCount}
          </div>
          <div className={styles.validationLine}>
            todos: {caseState.contextPack.includedTodoIds.length} · attachments: {caseState.contextPack.includedAttachmentIds.length} · folders: {caseState.contextPack.includedFolderImportIds.length}
          </div>
        </div>
      ) : null}

      {(validation?.warnings.length || validation?.errors.length) ? (
        <div className={`${styles.validationBox}${validation.errors.length ? ' error' : ' warning'}`}>
          {validation.errors.map((error) => (
            <div key={error} className={styles.validationLine}>{error}</div>
          ))}
          {validation.warnings.map((warning) => (
            <div key={warning} className={styles.validationLine}>{warning}</div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
