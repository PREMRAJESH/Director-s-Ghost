import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent-amber)] text-[#111113] font-semibold hover:bg-[var(--accent-amber-strong)] border border-[var(--accent-amber)]',
  secondary:
    'bg-[var(--bg-raised)] text-[var(--text-primary)] border border-[var(--divider-light)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-bold)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
  danger:
    'bg-[var(--status-failed-dim)] text-[var(--status-failed)] border border-[rgba(217,100,94,0.45)] hover:bg-[rgba(217,100,94,0.24)]',
};

const SIZE_STYLES: Record<ButtonSize, string> = {
  sm: 'h-[24px] px-2 text-[11px] gap-1 rounded-[var(--radius-sm)]',
  md: 'h-[28px] px-2.5 text-[12px] gap-1.5 rounded-[var(--radius-md)]',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  leftIcon,
  rightIcon,
  className = '',
  disabled,
  children,
  ...rest
}) => {
  return (
    <button
      type="button"
      disabled={disabled}
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer active:translate-y-[0.5px] disabled:opacity-40 disabled:cursor-not-allowed ${VARIANT_STYLES[variant]} ${SIZE_STYLES[size]} ${className}`}
      {...rest}
    >
      {leftIcon}
      {children}
      {rightIcon}
    </button>
  );
};
