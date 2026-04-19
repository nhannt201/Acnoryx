import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal, Button, Select, Input, Toggle, Text } from '@/components/atoms'
import { LanguageSelector } from '@/components/molecules'
import { useAppStore } from '@/stores/appStore'
import { fetchModels, getDefaultUrl } from '@/utils/api'
import type { ModelInfo, WorkspacePermissions } from '@/types'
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
  const workspacePath = useAppStore((s) => s.workspacePath)

  const [baseUrl, setBaseUrl] = useState(providerConfig.baseUrl)
  const [model, setModel] = useState(providerConfig.model)
  const [models, setModels] = useState<ModelInfo[]>([])
  const [provider, setProvider] = useState(providerConfig.provider)

  useEffect(() => {
    if (settingsOpen) {
      setBaseUrl(providerConfig.baseUrl)
      setModel(providerConfig.model)
      setProvider(providerConfig.provider)
      loadModels()
    }
  }, [settingsOpen])

  const loadModels = async () => {
    const result = await fetchModels(providerConfig.baseUrl, providerConfig.provider)
    setModels(result)
  }

  const handleSave = () => {
    setProviderConfig({ provider, baseUrl, model })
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
              onChange={(e) => setModel(e.target.value)}
              placeholder={t('setup.selectModel')}
            />
          </div>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t('settings.workspace')}</h3>
          {workspacePath && (
            <div className={styles.field}>
              <Text size="xs" color="tertiary" mono>{workspacePath}</Text>
            </div>
          )}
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
          <Button variant="ghost" size="sm" onClick={resetWorkspacePermissions}>
            {t('settings.resetPermissions')}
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
