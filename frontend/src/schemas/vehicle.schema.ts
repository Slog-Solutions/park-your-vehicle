import { z } from 'zod';
import { requiredString, vehicleNumberSchema } from '@/schemas/common.schema';
import * as msg from '@/utils/validationMessages';

export const vehicleSchema = z.object({
  licensePlate: vehicleNumberSchema,
  vehicleType: requiredString("Vehicle type is required"),
  make: requiredString("Brand/Make is required"),
  model: requiredString("Model is required"),
  year: z.coerce.number().int().min(1900, "Invalid year").max(new Date().getFullYear() + 1, "Year cannot be in the future").optional().nullable(),
  color: z.string().trim().optional().nullable(),
  chassisNumber: z.string().trim().optional().nullable(),
  registrationDate: z.string().trim().optional().nullable(),
});

export type VehicleInput = z.infer<typeof vehicleSchema>;
