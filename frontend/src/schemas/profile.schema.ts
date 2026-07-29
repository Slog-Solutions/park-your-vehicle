import { z } from 'zod';
import { personName, address, cityName, stateName, zipcodeSchema } from '@/schemas/common.schema';

export const editProfileSchema = z.object({
  name: personName,
  address: address,
  city: cityName,
  state: stateName,
  pincode: zipcodeSchema,
  adhar: z.string().trim().optional().or(z.literal('')),
});

export type ProfileInput = z.infer<typeof editProfileSchema>;
