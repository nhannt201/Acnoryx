import { HTMLAttributes, forwardRef } from 'react';
import styles from '../workbench/WorkspaceApp.module.css';

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'sm' | 'md' | 'lg';
  rounded?: boolean;
}

const paddingMap: Record<string, string> = {
  sm: 'var(--space-1)',
  md: 'var(--space-2)',
  lg: 'var(--space-3)',
};

export const GlassCard = forwardRef<HTMLDivElement, GlassCardProps>(function GlassCard(
  { children, className = '', onClick, padding = 'md', rounded = true, style, ...rest },
  ref
) {
  return (
    <div
      ref={ref}
      className={`${styles.overviewCard} ${className}`.trim()}
      onClick={onClick}
      style={{
        padding: paddingMap[padding],
        borderRadius: rounded ? '12px' : '0',
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
});
