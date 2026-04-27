import { InputHTMLAttributes, TextareaHTMLAttributes, forwardRef } from 'react';
import styles from '../workbench/WorkspaceApp.module.css';

type ElementType = 'input' | 'textarea';

interface GlassInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  as?: ElementType;
  value: string | number | readonly string[] | undefined;
  onChange: ((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void) | undefined;
  placeholder?: string;
  className?: string;
}

export const GlassInput = forwardRef<
  HTMLInputElement | HTMLTextAreaElement,
  GlassInputProps
>(function GlassInput(
  { as = 'input', value, onChange, placeholder, className = '', ...rest },
  ref
) {
  const inputClass = as === 'textarea' ? styles.composerInput : styles.inlineInput;

  if (as === 'textarea') {
    return (
      <textarea
        ref={ref as React.Ref<HTMLTextAreaElement>}
        className={`${styles[inputClass]} ${className}`.trim()}
        placeholder={placeholder}
        onChange={onChange}
        value={value}
        {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)}
      />
    );
  }

  return (
    <input
      ref={ref as React.Ref<HTMLInputElement>}
      className={`${styles[inputClass]} ${className}`.trim()}
      placeholder={placeholder}
      onChange={onChange}
      value={value}
      {...(rest as InputHTMLAttributes<HTMLInputElement>)}
    />
  );
});
