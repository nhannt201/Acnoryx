import { forwardRef, InputHTMLAttributes } from 'react'
import styles from './Toggle.module.css'

type ToggleSize = 'sm' | 'md' | 'lg'

interface ToggleProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> {
  label?: string
  toggleSize?: ToggleSize
}

export const Toggle = forwardRef<HTMLInputElement, ToggleProps>(
  ({ label, toggleSize = 'md', className, ...props }, ref) => {
    const cls = [styles.wrapper, styles[toggleSize], className].filter(Boolean).join(' ')

    return (
      <label className={cls}>
        <input ref={ref} type="checkbox" className={styles.input} {...props} />
        <span className={styles.track}>
          <span className={styles.thumb} />
        </span>
        {label && <span className={styles.label}>{label}</span>}
      </label>
    )
  }
)

Toggle.displayName = 'Toggle'
