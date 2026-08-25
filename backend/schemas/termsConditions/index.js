import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';

export const createTermsDraftSchema = z.object({
  content: z.string().min(1, { message: 'Terms content is required' }),
  type: z.enum(['buyer', 'seller', 'general'])
}).strict();

export const updateTermsSchema = z.object({
  body: z.object({
    content: z.string().min(1, { message: 'Terms content is required' })
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const publishTermsParamsSchema = z.object({
  id: objectIdSchema
}).strict();
