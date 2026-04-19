import { CSSProperties, ReactNode } from 'react'
import styles from './Text.module.css'

type TextSize = '2xs' | 'xs' | 'sm' | 'base' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl'
type TextWeight = 'normal' | 'medium' | 'semibold' | 'bold'
type TextAs = 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'label' | 'div'

interface TextProps {
  children: ReactNode
  as?: TextAs
  size?: TextSize
  weight?: TextWeight
  italic?: boolean
  mono?: boolean
  color?: 'default' | 'secondary' | 'tertiary' | 'primary' | 'success' | 'warning' | 'error' | 'inverse'
  truncate?: boolean
  align?: 'left' | 'center' | 'right'
  className?: string
  style?: CSSProperties
}

export function Text({
  children,
  as: Component = 'span',
  size = 'base',
  weight = 'normal',
  italic,
  mono,
  color = 'default',
  truncate,
  align,
  className,
  style
}: TextProps) {
  const cls = [
    styles.text,
    styles[`size_${size}`],
    styles[`weight_${weight}`],
    styles[`color_${color}`],
    italic && styles.italic,
    mono && styles.mono,
    truncate && styles.truncate,
    align && styles[`align_${align}`],
    className
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <Component className={cls} style={style}>
      {children}
    </Component>
  )
}
