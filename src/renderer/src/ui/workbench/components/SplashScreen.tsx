import Lottie from 'lottie-react'
import logoLoading from '@/assets/lottie/logo-loading.json'
import { useTranslation } from 'react-i18next'
import styles from './SplashScreen.module.css'

export function SplashScreen() {
  const { t } = useTranslation()
  return (
    <div className={styles.container}>
      <div className={styles.logoWrapper}>
        <Lottie animationData={logoLoading} loop autoplay style={{ width: 512, height: 512 }} />
      </div>
      <h1 className={styles.appName}>{t('app.name', 'Acnoryx')}</h1>
      <p className={styles.subtitle}>{t('app.subtitle', 'Local Agent Tool')}</p>
    </div>
  )
}
