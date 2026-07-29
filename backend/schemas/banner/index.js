import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';

export const createBannerSchema = z.object({
  title: z.string().min(1, { message: 'Title is required' }),
  link: z.string().optional(),
  active: z.coerce.boolean().optional(),
  order: z.coerce.number().int().optional()
});

export const updateBannerOrderSchema = z.object({
  body: z.object({
    order: z.coerce.number().int()
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const bannerParamsSchema = z.object({
  id: objectIdSchema
}).strict();
