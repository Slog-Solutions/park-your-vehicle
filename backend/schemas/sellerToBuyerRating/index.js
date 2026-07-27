import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';

export const rateBuyerSchema = z.object({
  bookingId: objectIdSchema,
  score: z.coerce.number().min(1).max(5),
  comment: z.string().optional()
}).strict();

export const buyerRatingParamsSchema = z.object({
  buyerId: objectIdSchema
}).strict();

export const bookingRatingParamsSchema = z.object({
  bookingId: objectIdSchema
}).strict();
