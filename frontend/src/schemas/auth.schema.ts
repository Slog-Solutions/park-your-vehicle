import { z } from 'zod';
import { emailSchema, passwordSchema, requiredString, personName } from '@/schemas/common.schema';
import * as msg from '@/utils/validationMessages';

export const loginSchema = z.object({
  email: emailSchema,
  password: requiredString(msg.REQUIRED_FIELD),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: personName,
  email: emailSchema,
  password: passwordSchema,
  confirmPassword: requiredString("Please confirm your password"),
}).superRefine((data, ctx) => {
  if (data.password !== data.confirmPassword) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: msg.PASSWORDS_DO_NOT_MATCH,
      path: ['confirmPassword'],
    });
  }
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  password: passwordSchema,
  confirmPassword: requiredString("Please confirm your password"),
}).superRefine((data, ctx) => {
  if (data.password !== data.confirmPassword) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: msg.PASSWORDS_DO_NOT_MATCH,
      path: ['confirmPassword'],
    });
  }
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const deleteAccountSchema = z.object({
  email: emailSchema,
});

export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
