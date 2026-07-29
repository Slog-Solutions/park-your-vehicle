import { z } from 'zod';

export const phoneSchema = z.string().trim().regex(/^[6-9]\d{9}$/, {
  message: 'Phone number must be a valid 10-digit mobile number'
});
