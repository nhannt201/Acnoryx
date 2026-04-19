import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal, Button, Select, Input, Toggle, Text } from '@/components/atoms'
import { LanguageSelector } from '@/components/molecules'
import { useAppStore } from '@/stores/appStore'
import { fetchModels, getDefaultUrl, checkModelToolSupport, fetchModelContextWindow } from '@/utils/api'
import type { ModelInfo, WorkspacePermissions, ToolConfig } from '@/types'
import { DEFAULT_WORKSPACE_PERMISSIONS } from '@/types'
import styles from './SettingsModal.module.css'

export function SettingsModal() {
  const { t } = useTranslation()
  const settingsOpen = useAppStore((s) => s.settingsOpen)
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen)
  const providerConfig = useAppStore((s) => s.providerConfig)
  const setProviderConfig = useAppStore((s) => s.setProviderConfig)
  const workspacePermissions = useAppStore((s) => s.workspacePermissions)
  const setWorkspacePermissions = useAppStore((s) => s.setWorkspacePermissions)
  const resetWorkspacePermissions = useAppStore((s) => s.resetWorkspacePermissions)
  const toolConfigs = useAppStore((s) => s.toolConfigs)
  const setToolEnabled = useAppStore((s) => s.setToolEnabled)
  const resetToolConfigs = useAppStore((s) => s.resetToolConfigs)
  const customRootDir = useAppStore((s) => s.customRootDir)
  const setCustomRootDir = useAppStore((s) => s.setCustomRootDir)

  const [rootDir, setRootDir] = useState<string | null>(null)

  const [baseUrl, setBaseUrl] = useState(providerConfig.baseUrl)
  const [model, setModel] = useState(providerConfig.model)
  const [models, setModels] = useState<ModelInfo[]>([])
  const [provider, setProvider] = useState(providerConfig.provider)
  const [supportsTools, setSupportsTools] = useState(providerConfig.supportsTools ?? false)
  const [checkingTools, setCheckingTools] = useState(false)
  const [contextWindow, setContextWindow] = useState<number>(providerConfig.contextWindow ?? 32768)
  const [detectedContextWindow, setDetectedContextWindow] = useState<number | null>(providerConfig.detectedContextWindow ?? null)
  const [contextWindowError, setContextWindowError] = useState<string | null>(null)
  const [detectingCtx, setDetectingCtx] = useState(false)

  useEffect(() => {
    if (settingsOpen) {
      setBaseUrl(providerConfig.baseUrl)
      setModel(providerConfig.model)
      setProvider(providerConfig.provider)
      setSupportsTools(providerConfig.supportsTools ?? false)
      setContextWindow(providerConfig.contextWindow ?? 32768)
      setDetectedContextWindow(providerConfig.detectedContextWindow ?? null)
      setContextWindowError(null)
      loadModels()
      if (customRootDir) {
        setRootDir(customRootDir)
      } else {
        ;(window as any).api?.getRootDir?.().then((dir: string) => setRootDir(dir)).catch(() => {})
      }
    }
  }, [settingsOpen, customRootDir])

  const handleChangeRootDir = async () => {
    try {
      const dir = await (window as any).api?.selectRootDir?.()
      if (dir) {
        setCustomRootDir(dir)
        setRootDir(dir)
      }
    } catch {
      // ignore
    }
  }

  const loadModels = async () => {
    const result = await fetchModels(providerConfig.baseUrl, providerConfig.provider)
    setModels(result)
  }

  const handleModelChange = async (modelName: string) => {
    setModel(modelName)
    setCheckingTools(true)
    setDetectingCtx(true)
    const [supported, detected] = await Promise.all([
      checkModelToolSupport(baseUrl, provider, modelName),
      fetchModelContextWindow(baseUrl, provider, modelName)
    ])
    setSupportsTools(supported)
    setCheckingTools(false)
    setDetectedContextWindow(detected)
    setDetectingCtx(false)
    if (detected) {
      setContextWindow(detected)
      setContextWindowError(null)
    }
  }

  const handleDetectContextWindow = async () => {
    if (!model) return
    setDetectingCtx(true)
    const detected = await fetchModelContextWindow(baseUrl, provider, model)
    setDetectingCtx(false)
    if (detected) {
      setDetectedContextWindow(detected)
      setContextWindow(detected)
      setContextWindowError(null)
    }
  }

  const handleContextWindowChange = (raw: string) => {
    const v = parseInt(raw, 10)
    if (isNaN(v) || v < 512) return
    setContextWindow(v)
    if (detectedContextWindow && v > detectedContextWindow) {
      setContextWindowError(t('settings.contextWindowOverLimit', { max: detectedContextWindow.toLocaleString() }))
    } else {
      setContextWindowError(null)
    }
  }

  const handleSave = () => {
    setProviderConfig({ provider, baseUrl, model, supportsTools, contextWindow, detectedContextWindow: detectedContextWindow ?? undefined })
    setSettingsOpen(false)
  }

  const handlePermissionToggle = (key: keyof WorkspacePermissions) => {
    setWorkspacePermissions({ ...workspacePermissions, [key]: !workspacePermissions[key] })
  }

  return (
    <Modal
      open={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      title={t('settings.title')}
      footer={
        <>
          <Button variant="ghost" onClick={() => setSettingsOpen(false)}>
            {t('settings.cancel')}
          </Button>
          <Button onClick={handleSave}>{t('settings.save')}</Button>
        </>
      }
    >
      <div className={styles.content}>
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t('settings.general')}</h3>
          <div className={styles.field}>
            <LanguageSelector />
          </div>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t('settings.provider')}</h3>
          <div className={styles.field}>
            <Select
              label={t('settings.provider')}
              options={[
                { value: 'ollama', label: 'Ollama' },
                { value: 'lmstudio', label: 'LM Studio' }
              ]}
              value={provider}
              onChange={(e) => {
                const p = e.target.value as 'ollama' | 'lmstudio'
                setProvider(p)
                setBaseUrl(getDefaultUrl(p))
              }}
            />
          </div>
          <div className={styles.field}>
            <Input
              label={t('settings.baseUrl')}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <Select
              label={t('settings.model')}
              options={models.map((m) => ({ value: m.name, label: m.name }))}
              value={model}
              onChange={(e) => handleModelChange(e.target.value)}
              placeholder={t('setup.selectModel')}
            />
            <div className={styles.toolSupportBadge}>
              {checkingTools ? (
                <Text size="xs" color="tertiary">⏳ {t('settings.checkingTools')}</Text>
              ) : model ? (
                <Text size="xs" color={supportsTools ? 'success' : 'tertiary'}>
                  {supportsTools ? '✓ ' + t('settings.toolsSupported') : '⚠ ' + t('settings.toolsNotSupported')}
                </Text>
              ) : null}
            </div>
          </div>

          {/* Context window */}
          <div className={styles.field}>
            <div className={styles.contextWindowRow}>
              <Input
                label={t('settings.contextWindow')}
                type="number"
                value={contextWindow.toString()}
                onChange={(e) => handleContextWindowChange(e.target.value)}
              />
              <button
                className={styles.detectBtn}
                onClick={handleDetectContextWindow}
                disabled={!model || detectingCtx}
                title={t('settings.autoDetect')}
              >
                {detectingCtx ? '⏳' : '⟳'}
              </button>
            </div>
            {detectedContextWindow && (
              <Text size="xs" color="tertiary">
                {t('settings.contextWindowDetected', { n: detectedContextWindow.toLocaleString() })}
              </Text>
            )}
            {contextWindowError && (
              <Text size="xs" color="error">{contextWindowError}</Text>
            )}
            {detectedContextWindow && contextWindow !== detectedContextWindow && !contextWindowError && (
              <Button variant="ghost" size="sm" onClick={() => { setContextWindow(detectedContextWindow); setContextWindowError(null) }}>
                {t('settings.resetContextWindow')}
              </Button>
            )}
          </div>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t('settings.rootDir')}</h3>
          <div className={styles.field}>
            <Text size="xs" color="tertiary">{t('settings.rootDirDesc')}</Text>
            {rootDir && (
              <Text size="xs" color="tertiary" mono style={{ marginTop: 4, wordBreak: 'break-all' }}>{rootDir}</Text>
            )}
            <Text size="xs" color="tertiary" style={{ marginTop: 4 }}>
              {t('settings.rootDirWorkspaces')} <code>workspaces/&lt;chat-id&gt;/</code>
            </Text>
            <div style={{ marginTop: 8 }}>
              <Button variant="ghost" onClick={handleChangeRootDir}>
                {t('changeRootDir', { defaultValue: 'Đổi thư mục gốc' })}
              </Button>
            </div>
          </div>
          <div className={styles.permissionsGrid}>
            <div className={styles.permissionRow}>
              <Toggle
                checked={workspacePermissions.read}
                onChange={() => handlePermissionToggle('read')}
                label={t('settings.permRead')}
                toggleSize="sm"
              />
            </div>
            <div className={styles.permissionRow}>
              <Toggle
                checked={workspacePermissions.write}
                onChange={() => handlePermissionToggle('write')}
                label={t('settings.permWrite')}
                toggleSize="sm"
              />
            </div>
            <div className={styles.permissionRow}>
              <Toggle
                checked={workspacePermissions.edit}
                onChange={() => handlePermissionToggle('edit')}
                label={t('settings.permEdit')}
                toggleSize="sm"
              />
            </div>
            <div className={styles.permissionRow}>
              <Toggle
                checked={workspacePermissions.delete}
                onChange={() => handlePermissionToggle('delete')}
                label={t('settings.permDelete')}
                toggleSize="sm"
              />
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={resetWorkspacePermissions}>
            {t('settings.resetPermissions')}
          </Button>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t('settings.tools')}</h3>
          <Text size="xs" color="tertiary" className={styles.toolsDesc}>
            {t('settings.toolsDesc')}
          </Text>
          {(['file', 'terminal', 'git', 'browser', 'memory', 'planning', 'search'] as const).map((category) => {
            const categoryTools = toolConfigs.filter((tc: ToolConfig) => tc.category === category)
            if (categoryTools.length === 0) return null
            return (
              <div key={category} className={styles.toolCategory}>
                <span className={styles.toolCategoryLabel}>{category}</span>
                <div className={styles.toolsList}>
                  {categoryTools.map((tool: ToolConfig) => (
                    <div key={tool.name} className={styles.toolRow}>
                      <Toggle
                        checked={tool.enabled}
                        onChange={() => setToolEnabled(tool.name, !tool.enabled)}
                        label={tool.label}
                        toggleSize="sm"
                      />
                      <span className={styles.toolDesc}>{tool.description}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
          <Button variant="outline" size="sm" onClick={resetToolConfigs}>
            {t('settings.resetTools')}
          </Button>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t('settings.about')}</h3>
          <p className={styles.aboutText}>
            Acnoryx - Local Agent Tool<br />
            {t('settings.version')}: 1.0.0
          </p>
        </section>
      </div>
    </Modal>
  )
}
