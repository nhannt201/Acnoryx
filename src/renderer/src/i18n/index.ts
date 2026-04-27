import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import vi from './vi.json'

const savedLang = localStorage.getItem('acnoryx-lang') || 'en'

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    vi: { translation: vi }
  },
  lng: savedLang,
  fallbackLng: undefined,
  interpolation: {
    escapeValue: false
  }
})

// Expose i18n on window for tLang helper (used in localize.ts)
;(window as unknown as Record<string, unknown>).i18n = i18n

export default i18n
