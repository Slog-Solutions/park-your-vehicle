import { FieldErrors } from 'react-hook-form';

export function formatZodError(error: any): Record<string, string> {
  const errors: Record<string, string> = {};
  if (error && error.issues) {
    error.issues.forEach((issue: any) => {
      const path = issue.path.join('.');
      errors[path] = issue.message;
    });
  }
  return errors;
}

export function getFieldError(errors: FieldErrors, name: string): string | undefined {
  if (!errors) return undefined;
  const parts = name.split('.');
  let current: any = errors;
  for (const part of parts) {
    if (current && typeof current === 'object') {
      current = current[part];
    } else {
      return undefined;
    }
  }
  return current?.message as string | undefined;
}

export function normalizeFormValues<T extends Record<string, any>>(values: T): T {
  const result: any = {};
  for (const key in values) {
    const val = values[key];
    if (typeof val === 'string') {
      result[key] = val.trim();
    } else if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof File)) {
      result[key] = normalizeFormValues(val);
    } else {
      result[key] = val;
    }
  }
  return result;
}
