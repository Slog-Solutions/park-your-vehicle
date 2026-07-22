import React from 'react';
import { cn } from '../../lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'glass' | 'outline' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading, children, disabled, ...props }, ref) => {
    const baseStyles =
      'inline-flex items-center justify-center font-bold rounded-xl transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-paper dark:focus-visible:ring-offset-ink disabled:opacity-45 disabled:pointer-events-none active:scale-[0.98]';

    // One brand red, used deliberately. No gradients, no competing accent colors.
    const variants = {
      primary: 'bg-brand-500 hover:bg-brand-600 text-white shadow-sm hover:shadow-card-hover',
      default: 'bg-ink dark:bg-white hover:bg-ink-800 dark:hover:bg-white/90 text-white dark:text-ink shadow-sm',
      glass: 'bg-white dark:bg-ink-800 hover:bg-paper dark:hover:bg-ink text-ink dark:text-white border border-line dark:border-line-dark shadow-sm',
      outline: 'border border-line dark:border-line-dark hover:bg-ink/[0.03] dark:hover:bg-white/5 text-ink dark:text-white',
      ghost: 'hover:bg-ink/[0.05] dark:hover:bg-white/10 text-ink-600 dark:text-white/70',
      danger: 'bg-brand-500 hover:bg-brand-600 text-white shadow-sm',
      success: 'bg-signal-available hover:bg-emerald-700 text-white shadow-sm',
    };

    const sizes = {
      sm: 'px-3 py-1.5 text-xs gap-1.5',
      md: 'px-4 py-2.5 text-sm gap-2',
      lg: 'px-6 py-3.5 text-base gap-2.5',
      icon: 'h-10 w-10 p-2 text-sm',
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading ? (
          <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
        ) : null}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
