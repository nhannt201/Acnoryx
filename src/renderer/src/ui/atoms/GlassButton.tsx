import { ButtonHTMLAttributes, forwardRef } from 'react';
import styles from '../workbench/WorkspaceApp.module.css';

export type GlassButtonVariant = 'primary' | 'secondary' | 'icon';
export type GlassButtonSize = 'sm' | 'md' | 'lg';

interface GlassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: GlassButtonVariant;
  size?: GlassButtonSize;
}

const variantClassMap: Record<GlassButtonVariant, string> = {
  primary: styles.primaryButton,
  secondary: styles.secondaryButton,
  icon: styles.iconButton,
};

const sizeStyleMap: Record<GlassButtonSize, React.CSSProperties> = {
  sm: { padding: 'var(--space-1) var(--space-1)', fontSize: '0.75rem' },
  md: { padding: 'var(--space-1) var(--space-1-5)' },
  lg: { padding: 'var(--space-1-5) var(--space-2)', fontSize: '1rem' },
};

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(function GlassButton(
  { variant = 'primary', size = 'md', className = '', disabled, children, ...rest },
  ref
) {
  const baseClass = variantClassMap[variant];
  const sizeStyle = sizeStyleMap[size];

  return (
    <button
      ref={ref}
      className={`${styles[baseClass]} ${className}`.trim()}
      disabled={disabled}
      style={{ ...sizeStyle }}
      {...rest}
    >
      {children}
    </button>
  );
});
