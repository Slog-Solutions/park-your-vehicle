import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';

export const saveTokenSchema = z.object({
  userId: objectIdSchema,
  fcmToken: z.string().min(1, { message: 'fcmToken is required' }),
  deviceInfo: z.record(z.any()).optional()
}).strict();

export const deleteTokenSchema = z.object({
  userId: objectIdSchema.optional(),
  fcmToken: z.string().min(1, { message: 'fcmToken is required' }).optional()
}).strict();
