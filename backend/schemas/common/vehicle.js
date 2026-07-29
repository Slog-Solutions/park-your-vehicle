import { z } from 'zod';

export const vehicleNumberSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{1,3}[ -]?\d{4}$/, {
  message: 'Invalid vehicle registration plate format'
});
