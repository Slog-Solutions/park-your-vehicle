import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';
import { OPERATOR_PERMISSION_KEYS } from '../../constants/operatorPermissions.js';

const passwordSchema = z
  .string()
  .min(8, { message: 'Password must be at least 8 characters' })
  .max(72, { message: 'Password must be at most 72 characters' })
  .regex(/[A-Za-z]/, { message: 'Password must contain a letter' })
  .regex(/[0-9]/, { message: 'Password must contain a digit' });

const permissionsSchema = z
  .array(z.enum(OPERATOR_PERMISSION_KEYS, { message: 'Unknown permission' }))
  .max(OPERATOR_PERMISSION_KEYS.length)
  .transform((arr) => [...new Set(arr)]);

const nameSchema = z.string().trim().min(2, { message: 'Name must be at least 2 characters' }).max(80);
const contactEmailSchema = z.string().trim().toLowerCase().email({ message: 'Invalid email' }).max(120);
const contactPhoneSchema = z.string().trim().regex(/^\+?[0-9]{8,15}$/, { message: 'Invalid phone number' });

export const idParamSchema = z.object({ id: objectIdSchema });

export const createOperatorSchema = z
  .object({
    name: nameSchema,
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]{4,30}$/, {
        message: 'Username must be 4-30 characters: letters, numbers, dot, underscore or hyphen',
      }),
    password: passwordSchema.optional(),
    contactEmail: contactEmailSchema.optional().or(z.literal('').transform(() => undefined)),
    contactPhone: contactPhoneSchema.optional().or(z.literal('').transform(() => undefined)),
    permissions: permissionsSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const listOperatorsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['active', 'inactive', 'all']).default('all'),
  search: z.string().trim().max(60).optional(),
});

export const updateOperatorSchema = z
  .object({
    name: nameSchema.optional(),
    contactEmail: contactEmailSchema.nullable().optional().or(z.literal('').transform(() => null)),
    contactPhone: contactPhoneSchema.nullable().optional().or(z.literal('').transform(() => null)),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });

export const setPermissionsSchema = z.object({ permissions: permissionsSchema }).strict();

export const setStatusSchema = z
  .object({ isActive: z.boolean(), reason: z.string().trim().max(200).optional() })
  .strict();

export const resetPasswordSchema = z.object({ password: passwordSchema.optional() }).strict();

export const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
