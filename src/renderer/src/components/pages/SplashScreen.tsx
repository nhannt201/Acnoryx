import { useState, useEffect } from 'react'
import Lottie from 'lottie-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/atoms'
import { LanguageSelector } from '@/components/molecules'
import { SetupLayout } from '@/components/templates'
import { useAppStore } from '@/stores/appStore'
import logoAnimation from '@/assets/lottie/logo-loading.json'
import styles from './SplashScreen.module.css'

export function SplashScreen() {
  const { t } = useTranslation()
  const setScreen = useAppStore((s) => s.setScreen)
  const [showContent, setShowContent] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setShowContent(true), 2000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <SetupLayout>
      <div className={styles.wrapper}>
        <div className={styles.logoWrapper}>
          <Lottie
            animationData={logoAnimation}
            loop={!showContent}
            className={styles.lottie}
          />
        </div>

        {showContent ? (
          <div className={styles.content}>
            <h1 className={styles.title}>{t('app.name')}</h1>
            <p className={styles.subtitle}>{t('app.subtitle')}</p>
            <p className={styles.description}>{t('splash.description')}</p>

            <div className={styles.langSection}>
              <LanguageSelector />
            </div>

            <Button size="lg" onClick={() => setScreen('setup')}>
              {t('splash.continue')} →
            </Button>
          </div>
        ) : (
          <p className={styles.loading}>{t('app.loading')}</p>
        )}
      </div>
    </SetupLayout>
  )
}
