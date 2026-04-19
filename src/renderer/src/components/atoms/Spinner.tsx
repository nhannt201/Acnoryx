import styles from './Spinner.module.css'

type SpinnerSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

interface SpinnerProps {
  size?: SpinnerSize
  className?: string
}

export function Spinner({ size = 'md', className }: SpinnerProps) {
  const cls = [styles.spinner, styles[size], className].filter(Boolean).join(' ')
  return <span className={cls} />
}
