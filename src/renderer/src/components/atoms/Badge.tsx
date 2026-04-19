import { ReactNode } from 'react'
import styles from './Badge.module.css'

type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'error' | 'info'
type BadgeSize = 'xs' | 'sm' | 'md'

interface BadgeProps {
  children: ReactNode
  variant?: BadgeVariant
  size?: BadgeSize
  dot?: boolean
  className?: string
}

export function Badge({ children, variant = 'default', size = 'sm', dot, className }: BadgeProps) {
  const cls = [styles.badge, styles[variant], styles[size], className].filter(Boolean).join(' ')

  return (
    <span className={cls}>
      {dot && <span className={styles.dot} />}
      {children}
    </span>
  )
}
