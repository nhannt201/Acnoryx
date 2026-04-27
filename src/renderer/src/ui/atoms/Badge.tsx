import { HTMLAttributes, forwardRef } from 'react';
import styles from '../workbench/WorkspaceApp.module.css';

export type BadgeVariant = 'default' | 'success' | 'warning' | 'error' | 'info';
export type BadgeSize = 'sm' | 'md';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: BadgeSize;
}

const sizeMap: Record<BadgeSize, string> = {
  sm: { fontSize: '0.65rem', padding: '2px 8px' },
  md: { fontSize: '0.75rem', padding: '4px 12px' },
};

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge(
  { children, variant = 'default', size = 'md', className = '', style, ...rest },
  ref
) {
  return (
    <span
      ref={ref}
      className={`${styles.overviewPill} ${className}`.trim()}
      style={{ ...sizeMap[size], ...style }}
      {...rest}
    >
      {children}
    </span>
  );
});
