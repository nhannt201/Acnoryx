import { CSSProperties, forwardRef, HTMLAttributes } from 'react';

interface DividerProps extends HTMLAttributes<HTMLDivElement> {
  vertical?: boolean;
}

export const Divider = forwardRef<HTMLDivElement, DividerProps>(function Divider(
  { className = '', vertical = false, style, ...rest },
  ref
) {
  const baseStyle: CSSProperties = vertical
    ? {
        width: '1px',
        minWidth: '1px',
        background: 'var(--color-border-subtle)',
        margin: '0 var(--space-1)',
      }
    : {
        height: '1px',
        background: 'var(--color-border-light, var(--color-border-subtle))',
        margin: 'var(--space-1) 0',
      };

  return (
    <div
      ref={ref}
      className={className}
      style={{ ...baseStyle, ...style }}
      role="separator"
      {...rest}
    />
  );
});
