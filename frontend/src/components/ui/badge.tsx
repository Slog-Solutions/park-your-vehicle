import React from 'react';
import { cn } from '../../lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'outline' | 'glass';
}

// Semantic-only palette: success = available, warning = limited, danger = full/brand.
// No decorative info/purple/sky variants — color here always means something.
export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'default',
  children,
  ...props
}) => {
  const variants = {
    default: 'bg-ink/[0.05] dark:bg-white/10 text-ink-600 dark:text-white/70 border border-line dark:border-line-dark',
    success: 'bg-signal-available/10 text-signal-available border border-signal-available/25',
    warning: 'bg-signal-limited/10 text-signal-limited border border-signal-limited/25',
    danger: 'bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/25',
    outline: 'border border-line dark:border-line-dark text-ink-600 dark:text-white/70',
    glass: 'bg-white/90 dark:bg-ink-800/90 text-ink dark:text-white border border-line dark:border-line-dark',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide',
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
};
