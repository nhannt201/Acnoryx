import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AppSettings, StreamStep } from '@shared/contracts'
import { statusLabel, stepIcon } from '../helpers'
import styles from '../WorkspaceApp.module.css'

export function StepStream({ steps, language }: { steps: StreamStep[]; language: AppSettings['language'] }) {
  const { t } = useTranslation()
  const [expandedId, setExpandedId] = useState<string | null>(null)

  return (
    <div className={styles.stepStream}>
      {steps.map((step) => {
        const expanded = expandedId === step.id
        return (
          <div key={step.id} className={styles.stepItem}>
            <button className={styles.stepSummary} type="button" onClick={() => setExpandedId(expanded ? null : step.id)}>
              <span className={styles.stepIcon}>{stepIcon(step)}</span>
              <span className={styles.stepText}>{step.summary}</span>
              <span className={styles.stepStatus}>{statusLabel(language, step.status)}</span>
              <span className={styles.stepArrow}>{expanded ? '▾' : '▸'}</span>
            </button>
            {expanded ? (
              <div className={styles.stepDetail}>
                <div className={styles.stepTitle}>{step.title}</div>
                {step.detail ? <pre className={styles.stepDetailText}>{step.detail}</pre> : null}
                {step.artifacts?.length ? (
                  <div className={styles.artifactList}>
                    {step.artifacts.map((artifact) => (
                      <span key={artifact} className={styles.artifactChip}>{artifact}</span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
