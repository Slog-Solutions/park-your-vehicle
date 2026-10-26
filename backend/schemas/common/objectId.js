import { z } from 'zod';

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, {
  message: 'Must be a valid 24-character hexadecimal MongoDB ObjectId'
});
