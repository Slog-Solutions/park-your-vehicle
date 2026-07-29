import React from 'react';
import { cn } from '../../lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, icon, ...props }, ref) => {
    if (icon) {
      return (
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400 dark:text-white/40">
            {icon}
          </span>
          <input
            ref={ref}
            className={cn(
              'glass-input h-11 w-full rounded-xl pl-9 pr-3 text-sm font-medium text-ink placeholder:text-ink-400 outline-none dark:text-white dark:placeholder:text-white/40',
              className
            )}
            {...props}
          />
        </div>
      );
    }
    return (
      <input
        ref={ref}
        className={cn(
          'glass-input h-11 w-full rounded-xl px-3.5 text-sm font-medium text-ink placeholder:text-ink-400 outline-none dark:text-white dark:placeholder:text-white/40',
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';
