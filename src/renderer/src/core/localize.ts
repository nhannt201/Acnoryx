import type { AppLanguage } from '@shared/contracts'

function isAppLanguage(value: string): value is AppLanguage {
  return value === 'en' || value === 'vi'
}

function looksLikeTranslationKey(value: string): boolean {
  return /^[a-z0-9_.:-]+$/i.test(value)
}

function resolveFlatKey(key: string): string | undefined {
  const segments = key.split('.')
  for (let split = segments.length - 1; split > 0; split -= 1) {
    const prefix = segments.slice(0, split).join('.')
    const suffix = segments.slice(split)
    const candidate = window.i18n.t(prefix, { returnObjects: true }) as unknown

    let current: unknown = candidate
    for (const part of suffix) {
      if (!current || typeof current !== 'object' || !(part in (current as Record<string, unknown>))) {
        current = undefined
        break
      }
      current = (current as Record<string, unknown>)[part]
    }

    if (typeof current === 'string') {
      return current
    }
  }

  return undefined
}

export function tLang(languageOrKey: AppLanguage | string, keyOrFallback?: string, fallback?: string): string {
  const explicitLanguage = isAppLanguage(languageOrKey)
  const key = explicitLanguage ? (keyOrFallback || '') : languageOrKey
  const translated = key ? (window.i18n?.t(key) ?? '') : ''

  if (translated && translated !== key) {
    return translated
  }

  const flatResolved = key ? resolveFlatKey(key) : undefined
  if (flatResolved) {
    return flatResolved
  }

  if (explicitLanguage && keyOrFallback !== undefined) {
    if (fallback !== undefined) {
      return looksLikeTranslationKey(keyOrFallback) ? fallback : (languageOrKey === 'vi' ? keyOrFallback : fallback)
    }

    return keyOrFallback
  }

  return keyOrFallback || key
}

export function formatRelativeTimestamp(timestamp: string, language: AppLanguage): string {
  const date = new Date(timestamp)
  return new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    month: 'short',
    day: '2-digit'
  }).format(date)
}
