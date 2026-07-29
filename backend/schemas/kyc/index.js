import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';

export const submitKycSchema = z.object({
  idType: z.string().min(1, { message: 'ID Document Type is required' }),
  idNumber: z.string().min(1, { message: 'ID Number is required' })
}).strict();

export const approveKycSchema = z.object({
  body: z.object({
    status: z.enum(['approved', 'rejected'], {
      errorMap: () => ({ message: 'Status must be approved or rejected' })
    }),
    rejectionReason: z.string().optional()
  }).strict(),
  params: z.object({
    selectedKycId: objectIdSchema
  }).strict()
});
