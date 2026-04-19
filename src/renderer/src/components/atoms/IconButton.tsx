import { ButtonHTMLAttributes, CSSProperties, forwardRef, ReactNode } from 'react'
import styles from './IconButton.module.css'

type IconButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'
type IconButtonVariant = 'ghost' | 'filled'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode
  size?: IconButtonSize
  variant?: IconButtonVariant
  tooltip?: string
  width?: number | string
  height?: number | string
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ icon, size = 'md', variant = 'ghost', tooltip, width, height, className, style, ...props }, ref) => {
    const cls = [styles.iconButton, styles[size], styles[variant], className]
      .filter(Boolean)
      .join(' ')

    const customStyle: CSSProperties = { ...style }
    if (width != null) customStyle.width = typeof width === 'number' ? `${width}px` : width
    if (height != null) customStyle.height = typeof height === 'number' ? `${height}px` : height

    return (
      <button ref={ref} className={cls} title={tooltip} style={customStyle} {...props}>
        {icon}
      </button>
    )
  }
)

IconButton.displayName = 'IconButton'
