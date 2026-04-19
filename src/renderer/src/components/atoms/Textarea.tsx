import { TextareaHTMLAttributes, CSSProperties, forwardRef } from 'react'
import styles from './Textarea.module.css'

type TextareaSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
  textareaSize?: TextareaSize
  fullWidth?: boolean
  width?: number | string
  height?: number | string
  minHeight?: number | string
  maxHeight?: number | string
  autoResize?: boolean
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      error,
      textareaSize = 'md',
      fullWidth = true,
      width,
      height,
      minHeight,
      maxHeight,
      autoResize,
      className,
      style,
      onInput,
      ...props
    },
    ref
  ) => {
    const wrapperCls = [styles.wrapper, fullWidth && styles.fullWidth].filter(Boolean).join(' ')

    const textareaCls = [
      styles.textarea,
      styles[textareaSize],
      error && styles.hasError,
      autoResize && styles.autoResize,
      className
    ]
      .filter(Boolean)
      .join(' ')

    const customStyle: CSSProperties = { ...style }
    if (width != null) customStyle.width = typeof width === 'number' ? `${width}px` : width
    if (height != null) customStyle.height = typeof height === 'number' ? `${height}px` : height
    if (minHeight != null)
      customStyle.minHeight = typeof minHeight === 'number' ? `${minHeight}px` : minHeight
    if (maxHeight != null)
      customStyle.maxHeight = typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight

    const handleInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
      if (autoResize) {
        const el = e.currentTarget
        el.style.height = 'auto'
        el.style.height = `${el.scrollHeight}px`
      }
      onInput?.(e)
    }

    return (
      <div className={wrapperCls}>
        {label && (
          <label className={`${styles.label} ${styles[`label_${textareaSize}`]}`}>{label}</label>
        )}
        <textarea
          ref={ref}
          className={textareaCls}
          style={customStyle}
          onInput={handleInput}
          {...props}
        />
        {error && <span className={styles.errorText}>{error}</span>}
      </div>
    )
  }
)

Textarea.displayName = 'Textarea'
