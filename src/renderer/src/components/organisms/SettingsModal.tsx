import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal, Button, Select, Input, Toggle, Text } from '@/components/atoms'
import { LanguageSelector } from '@/components/molecules'
import { useAppStore } from '@/stores/appStore'
import { fetchModels, getDefaultUrl, fetchModelCapabilities, fetchModelContextWindow } from '@/utils/api'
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
  const [supportsImages, setSupportsImages] = useState(providerConfig.supportsImages ?? false)
  const [checkingCaps, setCheckingCaps] = useState(false)
  const [contextWindowRaw, setContextWindowRaw] = useState<string>(
    providerConfig.contextWindow != null ? providerConfig.contextWindow.toString() : ''
  )
  const [contextWindow, setContextWindow] = useState<number | null>(providerConfig.contextWindow ?? null)
  const [detectedContextWindow, setDetectedContextWindow] = useState<number | null>(providerConfig.detectedContextWindow ?? null)
  const [contextWindowError, setContextWindowError] = useState<string | null>(null)
  const [detectingCtx, setDetectingCtx] = useState(false)

  // Migration state
  const [migration, setMigration] = useState<{ active: boolean; done: number; total: number; error?: string } | null>(null)
  const migrationCleanupRef = useRef<(() => void) | null>(null)

  // Debounce ref for url changes
  const urlDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (settingsOpen) {
      setBaseUrl(providerConfig.baseUrl)
      setModel(providerConfig.model)
      setProvider(providerConfig.provider)
      setSupportsTools(providerConfig.supportsTools ?? false)
      setSupportsImages(providerConfig.supportsImages ?? false)
      setContextWindowRaw(providerConfig.contextWindow != null ? providerConfig.contextWindow.toString() : '')
      setContextWindow(providerConfig.contextWindow ?? null)
      setDetectedContextWindow(providerConfig.detectedContextWindow ?? null)
      setContextWindowError(null)
      setMigration(null)
      loadModels(providerConfig.baseUrl, providerConfig.provider)
      if (customRootDir) {
        setRootDir(customRootDir)
      } else {
        ;(window.api as any)?.getRootDir?.().then((dir: string) => setRootDir(dir)).catch(() => {})
      }
    }
  }, [settingsOpen])

  const handleChangeRootDir = async () => {
    try {
      const dir = await window.api.selectRootDir?.()
      if (!dir) return
      const oldDir = rootDir || customRootDir
      if (oldDir && oldDir !== dir) {
        // Ask whether to migrate or skip
        const shouldMigrate = window.confirm(
          t('settings.migrateDirPrompt', { defaultValue: `Copy data from\n${oldDir}\nto\n${dir}?\n\nChọn OK để copy, Cancel để bỏ qua.` })
        )
        if (shouldMigrate) {
          setMigration({ active: true, done: 0, total: 0 })
          // Subscribe to progress events
          const cleanup = window.api.onMigrationProgress?.((p) => {
            setMigration({ active: true, done: p.done, total: p.total })
          })
          if (cleanup) migrationCleanupRef.current = cleanup
          const result = await window.api.migrateRootDir(oldDir, dir)
          migrationCleanupRef.current?.()
          migrationCleanupRef.current = null
          if (result.success) {
            setMigration({ active: false, done: result.moved, total: result.moved })
          } else {
            setMigration({ active: false, done: 0, total: 0, error: result.error })
          }
        }
      }
      setCustomRootDir(dir)
      setRootDir(dir)
    } catch {
      // ignore
    }
  }

  const loadModels = async (url = baseUrl, prov = provider) => {
    const result = await fetchModels(url, prov)
    setModels(result)
  }

  // Auto-reload models when provider changes
  const handleProviderChange = (p: 'ollama' | 'lmstudio') => {
    setProvider(p)
    const newUrl = getDefaultUrl(p)
    setBaseUrl(newUrl)
    loadModels(newUrl, p)
  }

  // Auto-reload models when base URL changes (debounced)
  const handleBaseUrlChange = (url: string) => {
    setBaseUrl(url)
    if (urlDebounceRef.current) clearTimeout(urlDebounceRef.current)
    urlDebounceRef.current = setTimeout(() => {
      loadModels(url, provider)
    }, 800)
  }

  const handleModelChange = async (modelName: string) => {
    setModel(modelName)
    setCheckingCaps(true)
    setDetectingCtx(true)
    const caps = await fetchModelCapabilities(baseUrl, provider, modelName)
    setSupportsTools(caps.supportsTools)
    setSupportsImages(caps.supportsImages)
    setCheckingCaps(false)
    setDetectingCtx(false)
    setDetectedContextWindow(caps.contextLength)
    if (caps.contextLength) {
      setContextWindow(caps.contextLength)
      setContextWindowRaw(caps.contextLength.toString())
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
      setContextWindowRaw(detected.toString())
      setContextWindowError(null)
    }
  }

  const handleContextWindowChange = (raw: string) => {
    setContextWindowRaw(raw)
    if (raw.trim() === '') {
      // Empty = use model's own max context, don't send num_ctx
      setContextWindow(null)
      setContextWindowError(null)
      return
    }
    const v = parseInt(raw, 10)
    if (isNaN(v) || v < 1) return
    setContextWindow(v)
    if (detectedContextWindow && v > detectedContextWindow) {
      setContextWindowError(t('settings.contextWindowOverLimit', { max: detectedContextWindow.toLocaleString() }))
    } else {
      setContextWindowError(null)
    }
  }

  const handleSave = () => {
    setProviderConfig({
      provider, baseUrl, model,
      supportsTools, supportsImages,
      contextWindow: contextWindow ?? undefined,
      detectedContextWindow: detectedContextWindow ?? undefined
    })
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
              onChange={(e) => handleProviderChange(e.target.value as 'ollama' | 'lmstudio')}
            />
          </div>
          <div className={styles.field}>
            <Input
              label={t('settings.baseUrl')}
              value={baseUrl}
              onChange={(e) => handleBaseUrlChange(e.target.value)}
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
            {/* Capability badges */}
            <div className={styles.capabilityBadges}>
              {checkingCaps ? (
                <span className={styles.badge + ' ' + styles.badgeLoading}>⏳ {t('settings.checkingTools')}</span>
              ) : model ? (
                <>
                  <span className={`${styles.badge} ${supportsTools ? styles.badgeOk : styles.badgeOff}`}>
                    {supportsTools ? '✓' : '✗'} {t('settings.capTools', { defaultValue: 'Tools' })}
                  </span>
                  <span className={`${styles.badge} ${supportsImages ? styles.badgeOk : styles.badgeOff}`}>
                    {supportsImages ? '✓' : '✗'} {t('settings.capImages', { defaultValue: 'Vision' })}
                  </span>
                  {detectedContextWindow && (
                    <span className={`${styles.badge} ${styles.badgeInfo}`}>
                      {(detectedContextWindow / 1000).toFixed(0)}K ctx
                    </span>
                  )}
                </>
              ) : null}
            </div>
          </div>

          {/* Context window */}
          <div className={styles.field}>
            <div className={styles.contextWindowRow}>
              <Input
                label={t('settings.contextWindow')}
                type="number"
                value={contextWindowRaw}
                placeholder={detectedContextWindow ? detectedContextWindow.toLocaleString() : t('settings.contextWindowAuto', { defaultValue: 'Auto (model max)' })}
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
            {contextWindow == null && (
              <Text size="xs" color="tertiary">
                {t('settings.contextWindowAutoHint', { defaultValue: 'Empty = use model\'s maximum context (no num_ctx sent)' })}
              </Text>
            )}
            {contextWindowError && (
              <Text size="xs" color="error">{contextWindowError}</Text>
            )}
            {detectedContextWindow && contextWindow !== detectedContextWindow && (
              <Button variant="ghost" size="sm" onClick={() => {
                setContextWindow(detectedContextWindow)
                setContextWindowRaw(detectedContextWindow.toString())
                setContextWindowError(null)
              }}>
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
              {t('settings.rootDirWorkspaces')} <code>workspaces/&lt;chat-id&gt;/history/</code>
            </Text>
            <div style={{ marginTop: 8 }}>
              <Button variant="ghost" onClick={handleChangeRootDir} disabled={migration?.active}>
                {t('settings.changeRootDir', { defaultValue: 'Đổi thư mục gốc' })}
              </Button>
            </div>
            {/* Migration progress */}
            {migration && (
              <div className={styles.migrationBox}>
                {migration.active ? (
                  <>
                    <div className={styles.migrationLabel}>
                      {t('settings.migrating', { defaultValue: 'Đang sao chép...' })} {migration.done}/{migration.total}
                    </div>
                    <div className={styles.migrationBar}>
                      <div
                        className={styles.migrationFill}
                        style={{ width: migration.total > 0 ? `${Math.round((migration.done / migration.total) * 100)}%` : '0%' }}
                      />
                    </div>
                  </>
                ) : migration.error ? (
                  <Text size="xs" color="error">⚠ {migration.error}</Text>
                ) : (
                  <Text size="xs" color="success">
                    ✓ {t('settings.migrationDone', { defaultValue: `Đã sao chép ${migration.done} tệp thành công.`, count: migration.done })}
                  </Text>
                )}
              </div>
            )}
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
          {/* Tool mode notice */}
          {model && (
            <div className={`${styles.toolModeNotice} ${supportsTools ? styles.toolModeNative : styles.toolModeFallback}`}>
              {supportsTools ? (
                <span>⚡ {t('settings.toolModeNative', { defaultValue: 'Native tool calling — model handles tool calls directly.' })}</span>
              ) : (
                <span>📝 {t('settings.toolModeFallback', { defaultValue: 'Prompt-based fallback — tools work via structured text since this model doesn\'t support native tool calling.' })}</span>
              )}
            </div>
          )}
          {(['file', 'folder', 'terminal', 'git', 'browser', 'memory', 'planning', 'search', 'agent'] as const).map((category) => {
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
