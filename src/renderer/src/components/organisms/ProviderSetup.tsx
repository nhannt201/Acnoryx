import { useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Server, CheckCircle, XCircle, Loader } from 'lucide-react'
import { Button, Input, Select } from '@/components/atoms'
import { ProviderCard } from '@/components/molecules'
import { useAppStore } from '@/stores/appStore'
import { checkProvider, fetchModels, getDefaultUrl, checkModelToolSupport, fetchModelContextWindow } from '@/utils/api'
import type { ModelInfo, Provider } from '@/types'
import styles from './ProviderSetup.module.css'

type UrlStatus = 'idle' | 'checking' | 'ok' | 'error'

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export function ProviderSetup() {
  const { t } = useTranslation()
  const providerConfig = useAppStore((s) => s.providerConfig)
  const setProviderConfig = useAppStore((s) => s.setProviderConfig)
  const setScreen = useAppStore((s) => s.setScreen)

  const [selectedProvider, setSelectedProvider] = useState<Provider>(providerConfig.provider)
  const [baseUrl, setBaseUrl] = useState(providerConfig.baseUrl)
  const [useCustomUrl, setUseCustomUrl] = useState(false)
  const [models, setModels] = useState<ModelInfo[]>([])
  const [selectedModel, setSelectedModel] = useState(providerConfig.model)
  const [ollamaStatus, setOllamaStatus] = useState<'idle' | 'scanning' | 'detected' | 'not-detected'>('idle')
  const [lmStudioStatus, setLmStudioStatus] = useState<'idle' | 'scanning' | 'detected' | 'not-detected'>('idle')
  const [loadingModels, setLoadingModels] = useState(false)
  const [urlStatus, setUrlStatus] = useState<UrlStatus>('idle')
  const [urlError, setUrlError] = useState<string | null>(null)

  const debouncedUrl = useDebounce(baseUrl, 700)

  // Auto-scan on mount
  useEffect(() => {
    scanProviders()
  }, [])

  // Auto-fetch when debounced URL changes (only in custom URL mode)
  useEffect(() => {
    if (useCustomUrl && debouncedUrl) {
      triggerFetch(debouncedUrl)
    }
  }, [debouncedUrl, useCustomUrl])

  const scanProviders = async () => {
    setOllamaStatus('scanning')
    setLmStudioStatus('scanning')

    const ollamaResult = await checkProvider(getDefaultUrl('ollama'))
    setOllamaStatus(ollamaResult === 'ollama' ? 'detected' : 'not-detected')

    const lmResult = await checkProvider(getDefaultUrl('lmstudio'))
    setLmStudioStatus(lmResult === 'lmstudio' ? 'detected' : 'not-detected')

    if (ollamaResult === 'ollama') {
      setSelectedProvider('ollama')
      setBaseUrl(getDefaultUrl('ollama'))
      await loadModels('ollama', getDefaultUrl('ollama'))
    } else if (lmResult === 'lmstudio') {
      setSelectedProvider('lmstudio')
      setBaseUrl(getDefaultUrl('lmstudio'))
      await loadModels('lmstudio', getDefaultUrl('lmstudio'))
    }
  }

  const triggerFetch = useCallback(async (url: string) => {
    // Basic URL validation
    try {
      new URL(url)
    } catch {
      setUrlStatus('error')
      setUrlError('Invalid URL format')
      setModels([])
      return
    }

    setUrlStatus('checking')
    setUrlError(null)
    setLoadingModels(true)
    setModels([])

    // Auto-detect provider type from the custom URL
    const detected = await checkProvider(url)
    const effectiveProvider = detected ?? selectedProvider

    if (detected && detected !== selectedProvider) {
      setSelectedProvider(detected)
    }

    const result = await fetchModels(url, effectiveProvider)
    setLoadingModels(false)

    if (result.length > 0) {
      setModels(result)
      setSelectedModel(result[0].name)
      setUrlStatus('ok')
      setUrlError(null)
    } else {
      setModels([])
      setUrlStatus('error')
      setUrlError(detected ? t('setup.noModels') : 'Cannot connect. Make sure the provider is running at this URL.')
    }
  }, [selectedProvider, t])

  const loadModels = async (provider: Provider, url: string) => {
    setLoadingModels(true)
    const result = await fetchModels(url, provider)
    setModels(result)
    if (result.length > 0) {
      setSelectedModel(result[0].name)
    }
    setLoadingModels(false)
  }

  const handleProviderSelect = (provider: Provider) => {
    setSelectedProvider(provider)
    const url = useCustomUrl ? baseUrl : getDefaultUrl(provider)
    setBaseUrl(url)
    loadModels(provider, url)
  }

  const handleCustomUrlToggle = (checked: boolean) => {
    setUseCustomUrl(checked)
    if (!checked) {
      const defaultUrl = getDefaultUrl(selectedProvider)
      setBaseUrl(defaultUrl)
      setUrlStatus('idle')
      setUrlError(null)
      loadModels(selectedProvider, defaultUrl)
    }
  }

  const handleStart = async () => {
    const [supportsTools, detectedContextWindow] = await Promise.all([
      checkModelToolSupport(baseUrl, selectedProvider, selectedModel),
      fetchModelContextWindow(baseUrl, selectedProvider, selectedModel)
    ])
    setProviderConfig({
      provider: selectedProvider,
      baseUrl,
      model: selectedModel,
      supportsTools,
      contextWindow: detectedContextWindow ?? 32768,
      detectedContextWindow: detectedContextWindow ?? undefined
    })
    localStorage.setItem('acnoryx-setup-done', 'true')
    setScreen('chat')
  }

  const urlStatusIcon = () => {
    if (urlStatus === 'checking' || loadingModels) return <Loader size={14} className={styles.iconSpin} />
    if (urlStatus === 'ok') return <CheckCircle size={14} className={styles.iconOk} />
    if (urlStatus === 'error') return <XCircle size={14} className={styles.iconError} />
    return null
  }

  return (
    <div className={styles.wrapper}>
      <h1 className={styles.title}>{t('setup.title')}</h1>
      <p className={styles.description}>{t('setup.description')}</p>

      <div className={styles.providers}>
        <ProviderCard
          name="Ollama"
          description="localhost:11434"
          icon={<Server size={20} />}
          selected={selectedProvider === 'ollama'}
          status={ollamaStatus}
          onClick={() => handleProviderSelect('ollama')}
        />
        <ProviderCard
          name="LM Studio"
          description="localhost:1234"
          icon={<Server size={20} />}
          selected={selectedProvider === 'lmstudio'}
          status={lmStudioStatus}
          onClick={() => handleProviderSelect('lmstudio')}
        />
      </div>

      <div className={styles.urlSection}>
        <label className={styles.checkLabel}>
          <input
            type="checkbox"
            checked={useCustomUrl}
            onChange={(e) => handleCustomUrlToggle(e.target.checked)}
          />
          {t('setup.useCustomUrl')}
        </label>

        {useCustomUrl && (
          <div className={styles.urlInputGroup}>
            <div className={styles.urlInputWrapper}>
              <Input
                label={t('setup.baseUrl')}
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="http://localhost:11434"
              />
              {urlStatusIcon() && (
                <span className={styles.urlStatusIcon}>{urlStatusIcon()}</span>
              )}
            </div>

            {urlError && (
              <div className={styles.urlErrorMsg}>
                <XCircle size={12} />
                {urlError}
              </div>
            )}

            {urlStatus === 'checking' && (
              <div className={styles.urlCheckingMsg}>
                <Loader size={12} className={styles.iconSpin} />
                Checking connection...
              </div>
            )}

            {urlStatus === 'ok' && models.length > 0 && (
              <div className={styles.urlOkMsg}>
                <CheckCircle size={12} />
                Connected — {models.length} model{models.length !== 1 ? 's' : ''} found
              </div>
            )}
          </div>
        )}
      </div>

      <div className={styles.modelSection}>
        <Select
          label={t('setup.model')}
          placeholder={loadingModels ? t('setup.scanning') : t('setup.selectModel')}
          options={models.map((m) => ({ value: m.name, label: m.size ? `${m.name} (${m.size})` : m.name }))}
          value={selectedModel}
          onChange={(e) => setSelectedModel(e.target.value)}
          disabled={loadingModels || models.length === 0}
        />
        {!loadingModels && models.length === 0 && !useCustomUrl && (
          <span className={styles.noModels}>{t('setup.noModels')}</span>
        )}
      </div>

      <Button
        size="lg"
        fullWidth
        onClick={handleStart}
        disabled={!selectedModel}
      >
        {t('setup.letsStart')} →
      </Button>
    </div>
  )
}
