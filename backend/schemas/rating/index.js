import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';

export const createRatingSchema = z.object({
  bookingId: objectIdSchema,
  score: z.coerce.number().min(1).max(5),
  comment: z.string().optional(),
  parkingSpaceId: objectIdSchema.optional()
}).strict();

export const getRatingsForUserSchema = z.object({
  userId: objectIdSchema
}).strict();

export const getRatingsForParkingSchema = z.object({
  parkingSpaceId: objectIdSchema
}).strict();
