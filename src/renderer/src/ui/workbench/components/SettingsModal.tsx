import { Settings2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AppSettings, ModelCapability } from '@shared/contracts'
import { DEFAULT_SETTINGS, MAIN_PROFILE_DEFINITIONS } from '@shared/contracts'
import { createCapabilityFromRuntime, estimateContextBudget, validateModelCapability } from '@shared/modelRegistry'
import { fetchModelCapabilities, fetchModels, getDefaultUrl } from '@/utils/api'
import { capabilityLabel, providerLabel } from '../helpers'
import styles from '../WorkspaceApp.module.css'

type ModelListItem = {
  name: string
  capability: ModelCapability | null
}

export function SettingsModal({
  settings,
  capability,
  models,
  onClose,
  onSave
}: {
  settings: AppSettings
  capability: ModelCapability | null
  models: ModelListItem[]
  onClose: () => void
  onSave: (settings: AppSettings) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<AppSettings>(settings)
  const [draftModels, setDraftModels] = useState<ModelListItem[]>(models)
  const [loadingModels, setLoadingModels] = useState(false)
  const previousProviderRef = useRef(settings.modelSelection.provider)

  useEffect(() => {
    setDraft(settings)
    previousProviderRef.current = settings.modelSelection.provider
  }, [settings])

  useEffect(() => {
    setDraftModels(models)
  }, [models])

  useEffect(() => {
    let cancelled = false
    const loadDraftModels = async () => {
      const baseUrl = draft.modelSelection.baseUrl.trim()
      if (!baseUrl) {
        if (!cancelled) setDraftModels([])
        return
      }

      setLoadingModels(true)
      try {
        const fetched = await fetchModels(baseUrl, draft.modelSelection.provider)
        const enriched = await Promise.all(fetched.map(async (model) => {
          try {
            const runtime = await fetchModelCapabilities(baseUrl, draft.modelSelection.provider, model.name)
            return {
              name: model.name,
              capability: createCapabilityFromRuntime({
                provider: draft.modelSelection.provider,
                modelId: model.name,
                displayName: model.name,
                maxContextTokens: runtime.contextLength,
                supportsTools: runtime.supportsTools,
                supportsVision: runtime.supportsImages
              })
            }
          } catch {
            return { name: model.name, capability: null }
          }
        }))

        if (!cancelled) {
          setDraftModels(enriched)
          setDraft((current) => {
            const hasCurrent = enriched.some((item) => item.name === current.modelSelection.modelId)
            if (hasCurrent) return current
            const fallback = enriched.find((item) => item.capability?.status !== 'unsupported')?.name || enriched[0]?.name || ''
            if (!fallback) return current
            return {
              ...current,
              modelSelection: {
                ...current.modelSelection,
                modelId: fallback
              }
            }
          })
        }
      } catch {
        if (!cancelled) setDraftModels([])
      } finally {
        if (!cancelled) setLoadingModels(false)
      }
    }

    void loadDraftModels()
    return () => {
      cancelled = true
    }
  }, [draft.modelSelection.baseUrl, draft.modelSelection.provider])

  const selectedCapability = useMemo(() => {
    const fromList = draftModels.find((model) => model.name === draft.modelSelection.modelId)?.capability || null
    return fromList || capability
  }, [capability, draft.modelSelection.modelId, draftModels])

  const validation = selectedCapability ? validateModelCapability(selectedCapability) : null
  const saveDisabled = !selectedCapability || !validation?.valid

  const wt = (key: string) => t(`settings.ui.${key}`, key)

  return (
    <div className={styles.modalBackdrop}>
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <div className={styles.panelTitle}>
            <Settings2 size={14} />
            <span>{wt('interface')}</span>
          </div>
          <button className={styles.iconButton} onClick={onClose} type="button">
            <X size={12} />
          </button>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.sectionTitle}>{wt('interface')}</div>
          <div className={styles.settingsGrid}>
            <label className={styles.field}>
              <span>{wt('languageOutput')}</span>
              <select value={draft.language} onChange={(event) => setDraft({ ...draft, language: event.target.value as AppSettings['language'] })}>
                <option value="vi">{t('languages.vi', 'Tiếng Việt')}</option>
                <option value="en">{t('languages.en', 'English')}</option>
              </select>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.compactUi} onChange={(event) => setDraft({ ...draft, compactUi: event.target.checked })} />
              <span>{wt('compactUi')}</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.autopilotDefault} onChange={(event) => setDraft({ ...draft, autopilotDefault: event.target.checked })} />
              <span>{wt('autopilotDefaultOn')}</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.fullAccessDefault} onChange={(event) => setDraft({ ...draft, fullAccessDefault: event.target.checked })} />
              <span>{wt('fullAccessDefault')}</span>
            </label>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.sectionTitle}>{wt('provider')}</div>
          <div className={styles.settingsGrid}>
            <label className={styles.field}>
              <span>{wt('provider')}</span>
              <select
                value={draft.modelSelection.provider}
                onChange={(event) => {
                  const nextProvider = event.target.value as AppSettings['modelSelection']['provider']
                  const previousProvider = previousProviderRef.current
                  const shouldSwapBaseUrl =
                    !draft.modelSelection.baseUrl.trim() ||
                    draft.modelSelection.baseUrl === getDefaultUrl(previousProvider)
                  previousProviderRef.current = nextProvider
                  setDraft({
                    ...draft,
                    modelSelection: {
                      ...draft.modelSelection,
                      provider: nextProvider,
                      baseUrl: shouldSwapBaseUrl ? getDefaultUrl(nextProvider) : draft.modelSelection.baseUrl,
                      modelId: ''
                    }
                  })
                }}
              >
                <option value="ollama">{t('providers.ollama', 'Ollama')}</option>
                <option value="lmstudio">{t('providers.lmstudio', 'LM Studio')}</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>{wt('base_url')}</span>
              <input
                value={draft.modelSelection.baseUrl}
                onChange={(event) => setDraft({
                  ...draft,
                  modelSelection: {
                    ...draft.modelSelection,
                    baseUrl: event.target.value,
                    modelId: ''
                  }
                })}
              />
            </label>
            <label className={styles.field}>
              <span>{wt('model')}</span>
              <select
                value={draft.modelSelection.modelId}
                onChange={(event) => setDraft({
                  ...draft,
                  modelSelection: {
                    ...draft.modelSelection,
                    modelId: event.target.value
                  }
                })}
              >
                <option value="">{loadingModels ? wt('loadingModels') : wt('selectModel')}</option>
                {draftModels.map((model) => (
                  <option
                    key={model.name}
                    value={model.name}
                    disabled={model.capability?.status === 'unsupported'}
                  >
                    {`${model.name} · ${capabilityLabel(model.capability, draft.language)} · ${model.capability?.maxContextTokens || 0} ctx · tools ${model.capability?.supportsToolUse ? 'yes' : 'no'} · files ${model.capability?.supportsNativeFileAttachments ? 'native' : 'preprocess'} · vision ${model.capability?.supportsVision ? 'yes' : 'no'}`}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.sectionTitle}>{wt('browserAndRuntime')}</div>
          <div className={styles.settingsGrid}>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.browserAutoAttach} onChange={(event) => setDraft({ ...draft, browserAutoAttach: event.target.checked })} />
              <span>{wt('autoAttachCurrentPage')}</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.browserFullPageScreenshot} onChange={(event) => setDraft({ ...draft, browserFullPageScreenshot: event.target.checked })} />
              <span>{wt('preferFullPageScreenshots')}</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.browserConsoleCapture} onChange={(event) => setDraft({ ...draft, browserConsoleCapture: event.target.checked })} />
              <span>{wt('browserConsoleCapture')}</span>
            </label>
            <label className={styles.fieldCheckbox}>
              <input type="checkbox" checked={draft.browserNetworkCapture} onChange={(event) => setDraft({ ...draft, browserNetworkCapture: event.target.checked })} />
              <span>{wt('browserNetworkCapture')}</span>
            </label>
            <label className={styles.field}>
              <span>{wt('workspaceRootPath')}</span>
              <input value={draft.workspaceRootPath || ''} onChange={(event) => setDraft({ ...draft, workspaceRootPath: event.target.value || undefined })} />
            </label>
            <label className={styles.field}>
              <span>{wt('sessionRetentionDays')}</span>
              <input type="number" min={1} value={draft.sessionRetentionDays} onChange={(event) => setDraft({ ...draft, sessionRetentionDays: Number(event.target.value) || DEFAULT_SETTINGS.sessionRetentionDays })} />
            </label>
            <label className={styles.field}>
              <span>{wt('memorySummarization')}</span>
              <select value={draft.memorySummarizationPolicy} onChange={(event) => setDraft({ ...draft, memorySummarizationPolicy: event.target.value as AppSettings['memorySummarizationPolicy'] })}>
                <option value="light">{t('settings.ui.summarizationPolicies.light', 'Light')}</option>
                <option value="balanced">{t('settings.ui.summarizationPolicies.balanced', 'Balanced')}</option>
                <option value="aggressive">{t('settings.ui.summarizationPolicies.aggressive', 'Aggressive')}</option>
              </select>
            </label>
            <label className={styles.field}>
              <span>{wt('terminalLineLimit')}</span>
              <input type="number" min={50} value={draft.terminalLineLimit} onChange={(event) => setDraft({ ...draft, terminalLineLimit: Number(event.target.value) || DEFAULT_SETTINGS.terminalLineLimit })} />
            </label>
          </div>
        </div>

        <div className={styles.settingsSection}>
          <div className={styles.sectionTitle}>{wt('mainProfiles')}</div>
          <div className={styles.settingsGrid}>
            {MAIN_PROFILE_DEFINITIONS.map((profile) => (
              <label key={profile.id} className={styles.field}>
                <span>{`${profile.defaultLabel} ${wt('displayName')}`}</span>
                <input
                  value={draft.profileDisplayNames[profile.id]}
                  onChange={(event) => setDraft({
                    ...draft,
                    profileDisplayNames: {
                      ...draft.profileDisplayNames,
                      [profile.id]: event.target.value
                    }
                  })}
                />
              </label>
            ))}
          </div>
        </div>

        <div className={styles.capabilityBox}>
          <div className={styles.capabilityStatus}>{capabilityLabel(selectedCapability, draft.language)}</div>
          <div className={styles.capabilityMeta}>
            {selectedCapability
              ? `${providerLabel(draft.modelSelection.provider, draft.language)} · ${selectedCapability.maxContextTokens} ctx · tools ${selectedCapability.supportsToolUse ? 'yes' : 'no'} · files ${selectedCapability.supportsNativeFileAttachments ? 'native' : 'preprocess'} · vision ${selectedCapability.supportsVision ? 'yes' : 'no'}`
              : wt('noCapabilityLoaded')}
          </div>
          {validation?.errors.map((error) => <div key={error} className={styles.validationLine}>{error}</div>)}
          {validation?.warnings.map((warning) => <div key={warning} className={styles.validationLine}>{warning}</div>)}
        </div>

        <div className={styles.modalFooter}>
          <button className={styles.secondaryButton} onClick={onClose} type="button">{wt('close')}</button>
          <button className={styles.primaryButton} onClick={() => onSave(draft)} type="button" disabled={saveDisabled}>{wt('save')}</button>
        </div>
      </div>
    </div>
  )
}
