import { z } from 'zod';

export const positiveAmountSchema = z.coerce.number().positive({
  message: 'Amount must be a positive number greater than zero'
});
