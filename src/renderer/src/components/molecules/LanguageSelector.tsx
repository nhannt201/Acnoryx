import { useTranslation } from 'react-i18next'
import { Globe } from 'lucide-react'
import styles from './LanguageSelector.module.css'

export function LanguageSelector() {
  const { i18n, t } = useTranslation()

  const languages = [
    { code: 'en', label: 'English' },
    { code: 'vi', label: 'Tiếng Việt' }
  ]

  const handleChange = (code: string) => {
    i18n.changeLanguage(code)
    localStorage.setItem('acnoryx-lang', code)
  }

  return (
    <div className={styles.wrapper}>
      <Globe size={14} className={styles.icon} />
      <span className={styles.label}>{t('splash.selectLanguage')}:</span>
      <div className={styles.options}>
        {languages.map((lang) => (
          <button
            key={lang.code}
            className={`${styles.option} ${i18n.language === lang.code ? styles.active : ''}`}
            onClick={() => handleChange(lang.code)}
          >
            {lang.label}
          </button>
        ))}
      </div>
    </div>
  )
}
