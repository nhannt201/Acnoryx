import { ReactNode } from 'react'
import styles from './SetupLayout.module.css'

interface SetupLayoutProps {
  children: ReactNode
}

export function SetupLayout({ children }: SetupLayoutProps) {
  return (
    <div className={styles.layout}>
      <div className={styles.titlebar} />
      <div className={styles.content}>{children}</div>
    </div>
  )
}
