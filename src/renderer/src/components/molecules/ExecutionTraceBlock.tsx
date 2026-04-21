import { Globe, Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AgentExecutionTrace, AgentStep, SubAgentToolStep } from '@/types'
import { ExpandableSection } from './ExpandableSection'
import styles from './ExecutionTraceBlock.module.css'

interface ExecutionTraceBlockProps {
  trace: AgentExecutionTrace
  isLive?: boolean
}

function buildContextSummary(trace: AgentExecutionTrace, tokenLabel: string): string | undefined {
  if (!trace.contextUsage) return undefined
  const { usedTokens, totalTokens, percent } = trace.contextUsage
  return `${usedTokens.toLocaleString()}/${totalTokens.toLocaleString()} ${tokenLabel} (${percent}%)`
}

function ToolStepSection({ step }: { step: SubAgentToolStep }) {
  return (
    <ExpandableSection
      title={step.label}
      description={step.detail}
      status={step.status}
      tone="execution"
      defaultExpanded={step.status === 'running'}
      autoExpandWhenRunning={true}
      autoCollapseWhenDone={true}
      icon={<Wrench size={14} />}
    />
  )
}

function AgentStepSection({ step }: { step: AgentStep }) {
  const hasNestedTools = !!step.subAgentTask?.toolSteps?.length
  const hasBody = hasNestedTools || !!step.detail

  return (
    <ExpandableSection
      title={step.label}
      description={!hasNestedTools ? step.detail : undefined}
      status={step.status}
      tone="execution"
      defaultExpanded={step.status === 'running' || step.collapsed === false}
      autoExpandWhenRunning={true}
      autoCollapseWhenDone={true}
      icon={step.type === 'subagent' || step.type === 'search' || step.type === 'browser' ? <Globe size={14} /> : <Wrench size={14} />}
      meta={step.subAgentTask?.toolSteps?.length ? `${step.subAgentTask.toolSteps.filter((tool) => tool.status === 'done').length}/${step.subAgentTask.toolSteps.length}` : undefined}
    >
      {hasBody ? (
        <div className={styles.stepBody}>
          {step.detail ? <div className={styles.detail}>{step.detail}</div> : null}
          {hasNestedTools ? (
            <div className={styles.toolList}>
              {step.subAgentTask?.toolSteps.map((toolStep) => (
                <ToolStepSection key={toolStep.id} step={toolStep} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </ExpandableSection>
  )
}

export function ExecutionTraceBlock({ trace, isLive = false }: ExecutionTraceBlockProps) {
  const { t } = useTranslation()
  const doneCount = trace.steps.filter((step) => step.status === 'done').length
  const contextSummary = buildContextSummary(trace, t('chat.tokens'))

  return (
    <div className={styles.wrapper}>
      <ExpandableSection
        title={trace.label}
        description={trace.summary || `${doneCount}/${trace.steps.length} ${t('chat.agentSteps').toLowerCase()}`}
        status={trace.status}
        tone="execution"
        defaultExpanded={isLive || trace.status === 'running'}
        meta={trace.autoMode ? t('chat.modeAutoShort') : t('chat.modeAskShort')}
      >
        <div className={styles.traceContent}>
          {contextSummary ? (
            <div className={styles.contextRow}>
              <span className={styles.contextLabel}>{t('chat.context')}</span>
              <span className={styles.contextValue}>{contextSummary}</span>
            </div>
          ) : null}

          <div className={styles.stepList}>
            {trace.steps.map((step) => (
              <AgentStepSection key={step.id} step={step} />
            ))}
          </div>
        </div>
      </ExpandableSection>
    </div>
  )
}