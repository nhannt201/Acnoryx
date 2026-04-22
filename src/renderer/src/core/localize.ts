import type { AppLanguage } from '@shared/contracts'

export function tLang(language: AppLanguage, vi: string, en: string): string {
  return language === 'vi' ? vi : en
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
