import { useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal, Button, Select, Input, Toggle, Text } from '@/components/atoms'
import { LanguageSelector } from '@/components/molecules'
import { useAppStore } from '@/stores/appStore'
import { fetchModels, getDefaultUrl, fetchModelCapabilities } from '@/utils/api'
import type { ModelInfo, WorkspacePermissions, ToolConfig } from '@/types'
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
  const resetAppState = useAppStore((s) => s.resetAppState)

  const [rootDir, setRootDir] = useState<string | null>(null)

  const [baseUrl, setBaseUrl] = useState(providerConfig.baseUrl)
  const [model, setModel] = useState(providerConfig.model)
  const [models, setModels] = useState<ModelInfo[]>([])
  const [provider, setProvider] = useState(providerConfig.provider)
  const [supportsTools, setSupportsTools] = useState(providerConfig.supportsTools ?? false)
  const [supportsImages, setSupportsImages] = useState(providerConfig.supportsImages ?? false)
  const [checkingCaps, setCheckingCaps] = useState(false)
  const [detectedContextWindow, setDetectedContextWindow] = useState<number | null>(providerConfig.detectedContextWindow ?? null)
  const [contextWindowInput, setContextWindowInput] = useState(providerConfig.contextWindow ? String(providerConfig.contextWindow) : '')

  // Migration state
  const [migration, setMigration] = useState<{ active: boolean; done: number; total: number; error?: string } | null>(null)
  const migrationCleanupRef = useRef<(() => void) | null>(null)

  // Debounce ref for url changes
  const urlDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const refreshCapabilities = async (
    url = baseUrl,
    prov = provider,
    modelName = model
  ) => {
    if (!modelName) return
    setCheckingCaps(true)
    try {
      const caps = await fetchModelCapabilities(url, prov, modelName)
      setSupportsTools(caps.supportsTools)
      setSupportsImages(caps.supportsImages)
      setDetectedContextWindow(caps.contextLength)
    } finally {
      setCheckingCaps(false)
    }
  }

  useEffect(() => {
    if (settingsOpen) {
      setBaseUrl(providerConfig.baseUrl)
      setModel(providerConfig.model)
      setProvider(providerConfig.provider)
      setSupportsTools(providerConfig.supportsTools ?? false)
      setSupportsImages(providerConfig.supportsImages ?? false)
      setDetectedContextWindow(providerConfig.detectedContextWindow ?? null)
      setContextWindowInput(providerConfig.contextWindow ? String(providerConfig.contextWindow) : '')
      setMigration(null)
      loadModels(providerConfig.baseUrl, providerConfig.provider)
      if (providerConfig.model) {
        void refreshCapabilities(providerConfig.baseUrl, providerConfig.provider, providerConfig.model)
      }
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
    await refreshCapabilities(baseUrl, provider, modelName)
  }

  const handleSave = () => {
    const parsedContextWindow = contextWindowInput.trim() ? Number(contextWindowInput.trim()) : null
    setProviderConfig({
      provider, baseUrl, model,
      supportsTools, supportsImages,
      contextWindow: parsedContextWindow && Number.isFinite(parsedContextWindow) && parsedContextWindow > 0
        ? Math.round(parsedContextWindow)
        : undefined,
      detectedContextWindow: detectedContextWindow ?? undefined
    })
    setSettingsOpen(false)
  }

  const activeContextWindow = contextWindowInput.trim()
    ? Number(contextWindowInput.trim()) || null
    : detectedContextWindow

  const handleResetAll = async () => {
    const confirmed = window.confirm(
      t('settings.resetAllConfirm', { defaultValue: 'Xóa toàn bộ dữ liệu Acnoryx và quay về màn khởi tạo?' })
    )
    if (!confirmed) return

    try {
      await window.api.resetAppData?.(customRootDir)
    } catch {
      // ignore disk cleanup failure and still reset local state
    }

    resetAppState()
    setRootDir(null)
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
                </>
              ) : null}
            </div>
            <div className={styles.infoCard}>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>{t('settings.contextWindowSource')}</span>
                <span className={styles.infoValue}>
                  {contextWindowInput.trim()
                    ? t('settings.contextWindowSourceManual', { defaultValue: 'Manual override' })
                    : t('settings.contextWindowSourceApi')}
                </span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>{t('settings.contextWindowActive')}</span>
                <span className={styles.infoValueMono}>
                  {activeContextWindow
                    ? t('settings.contextWindowDetected', { n: activeContextWindow.toLocaleString() })
                    : t('settings.contextWindowUnavailable')}
                </span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>{t('settings.contextWindowSourceApi')}</span>
                <span className={styles.infoValueMono}>
                  {detectedContextWindow
                    ? t('settings.contextWindowDetected', { n: detectedContextWindow.toLocaleString() })
                    : t('settings.contextWindowUnavailable')}
                </span>
              </div>
            </div>
            <Input
              label={t('settings.contextWindowOverride', { defaultValue: 'Manual override' })}
              value={contextWindowInput}
              inputMode="numeric"
              placeholder={detectedContextWindow ? String(detectedContextWindow) : '65536'}
              onChange={(e) => setContextWindowInput(e.target.value.replace(/[^\d]/g, ''))}
            />
            <Text size="xs" color="tertiary">{t('settings.contextWindowOverrideHint', { defaultValue: 'Leave empty to follow the latest value returned by the model API.' })}</Text>
            <div className={styles.sectionActionRow}>
              <Button variant="outline" size="sm" onClick={() => void refreshCapabilities()} disabled={checkingCaps || !model} title={t('settings.refreshContextWindowHint')}>
                {t('settings.refreshContextWindow')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setContextWindowInput('')}>
                {t('settings.resetContextWindow')}
              </Button>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t('settings.rootDir')}</h3>
          <div className={styles.field}>
            <Text size="xs" color="tertiary">{t('settings.rootDirDesc')}</Text>
            <div className={styles.infoCard}>
              {rootDir && (
                <div className={styles.infoRow}>
                  <span className={styles.infoLabel}>{t('settings.rootDirCurrent')}</span>
                  <span className={styles.infoValuePath}>{rootDir}</span>
                </div>
              )}
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>{t('settings.rootDirWorkspacePath')}</span>
                <span className={styles.infoValueMono}>workspaces/&lt;chat-id&gt;/</span>
              </div>
              <div className={styles.infoRow}>
                <span className={styles.infoLabel}>{t('settings.rootDirHistoryPath')}</span>
                <span className={styles.infoValueMono}>history/&lt;chat-id&gt;.json</span>
              </div>
            </div>
            <div className={styles.sectionActionRow}>
              <Button variant="outline" size="sm" onClick={handleChangeRootDir} disabled={migration?.active} title={t('settings.changeRootDirHint')}>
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

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t('settings.resetAll')}</h3>
          <Text size="xs" color="tertiary">{t('settings.resetAllDesc')}</Text>
          <div className={styles.sectionActionRow}>
            <Button variant="danger" size="sm" onClick={handleResetAll}>
              {t('settings.resetAllButton')}
            </Button>
          </div>
        </section>
      </div>
    </Modal>
  )
}
