import { InputHTMLAttributes, CSSProperties, forwardRef } from 'react'
import styles from './Input.module.css'

type InputSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  inputSize?: InputSize
  fullWidth?: boolean
  width?: number | string
  height?: number | string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, inputSize = 'md', fullWidth = true, width, height, className, style, ...props }, ref) => {
    const wrapperCls = [
      styles.wrapper,
      fullWidth && styles.fullWidth
    ].filter(Boolean).join(' ')

    const inputCls = [
      styles.input,
      styles[inputSize],
      error && styles.hasError,
      className
    ].filter(Boolean).join(' ')

    const customStyle: CSSProperties = { ...style }
    if (width != null) customStyle.width = typeof width === 'number' ? `${width}px` : width
    if (height != null) customStyle.height = typeof height === 'number' ? `${height}px` : height

    return (
      <div className={wrapperCls}>
        {label && <label className={`${styles.label} ${styles[`label_${inputSize}`]}`}>{label}</label>}
        <input
          ref={ref}
          className={inputCls}
          style={customStyle}
          {...props}
        />
        {error && <span className={styles.errorText}>{error}</span>}
      </div>
    )
  }
)

Input.displayName = 'Input'
