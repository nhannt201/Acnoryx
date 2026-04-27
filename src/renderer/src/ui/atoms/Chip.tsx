import { ButtonHTMLAttributes, forwardRef } from 'react';
import styles from '../workbench/WorkspaceApp.module.css';

interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  children: React.ReactNode;
  selected?: boolean;
}

export const Chip = forwardRef<HTMLButtonElement, ChipProps>(function Chip(
  { children, selected = false, className = '', ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      className={`${styles.profileChip} ${className}`.trim()}
      style={{
        border: selected ? '2px solid var(--color-primary-action)' : undefined,
      }}
      {...rest}
    >
      {children}
    </button>
  );
});
