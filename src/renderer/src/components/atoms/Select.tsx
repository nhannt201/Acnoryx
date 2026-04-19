import { SelectHTMLAttributes, CSSProperties, forwardRef } from 'react'
import styles from './Select.module.css'

type SelectSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  options: { value: string; label: string }[]
  placeholder?: string
  selectSize?: SelectSize
  fullWidth?: boolean
  width?: number | string
  height?: number | string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, options, placeholder, selectSize = 'md', fullWidth = true, width, height, className, style, ...props }, ref) => {
    const wrapperCls = [
      styles.wrapper,
      fullWidth && styles.fullWidth
    ].filter(Boolean).join(' ')

    const selectCls = [
      styles.select,
      styles[selectSize],
      className
    ].filter(Boolean).join(' ')

    const customStyle: CSSProperties = { ...style }
    if (width != null) customStyle.width = typeof width === 'number' ? `${width}px` : width
    if (height != null) customStyle.height = typeof height === 'number' ? `${height}px` : height

    return (
      <div className={wrapperCls}>
        {label && <label className={`${styles.label} ${styles[`label_${selectSize}`]}`}>{label}</label>}
        <select ref={ref} className={selectCls} style={customStyle} {...props}>
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    )
  }
)

Select.displayName = 'Select'
