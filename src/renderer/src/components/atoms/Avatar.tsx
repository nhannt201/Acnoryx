import { CSSProperties } from 'react'
import styles from './Avatar.module.css'

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

interface AvatarProps {
  src?: string
  alt?: string
  fallback?: string
  size?: AvatarSize
  className?: string
  style?: CSSProperties
}

export function Avatar({ src, alt, fallback, size = 'md', className, style }: AvatarProps) {
  const cls = [styles.avatar, styles[size], className].filter(Boolean).join(' ')

  if (src) {
    return <img className={cls} src={src} alt={alt || ''} style={style} />
  }

  return (
    <div className={cls} style={style}>
      <span className={styles.fallback}>{fallback || '?'}</span>
    </div>
  )
}
