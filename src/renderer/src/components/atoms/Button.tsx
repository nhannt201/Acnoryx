import { ButtonHTMLAttributes, CSSProperties, forwardRef } from 'react'
import styles from './Button.module.css'

type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  width?: number | string
  height?: number | string
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', fullWidth, width, height, className, style, children, ...props }, ref) => {
    const cls = [
      styles.button,
      styles[variant],
      styles[size],
      fullWidth && styles.fullWidth,
      className
    ].filter(Boolean).join(' ')

    const customStyle: CSSProperties = { ...style }
    if (width != null) customStyle.width = typeof width === 'number' ? `${width}px` : width
    if (height != null) customStyle.height = typeof height === 'number' ? `${height}px` : height

    return (
      <button ref={ref} className={cls} style={customStyle} {...props}>
        {children}
      </button>
    )
  }
)

Button.displayName = 'Button'
