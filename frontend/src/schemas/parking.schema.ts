import { z } from 'zod';
import { requiredString, zipcodeSchema, latitudeSchema, longitudeSchema, address, cityName, stateName, countryName } from '@/schemas/common.schema';
import * as consts from '@/constants/validation';
import * as msg from '@/utils/validationMessages';

const fileSchema = z.custom<File>((val) => val instanceof File, "Invalid file object")
  .refine((file) => file.size <= consts.MAX_IMAGE_SIZE, msg.MAX_IMAGE_SIZE_EXCEEDED)
  .refine((file) => ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type), msg.UNSUPPORTED_FILE_TYPE);

export const parkingSchema = z.object({
  title: requiredString("Title is required"),
  description: requiredString("Description is required"),
  street: address,
  city: cityName,
  state: stateName,
  country: countryName,
  zipCode: zipcodeSchema,
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  totalSpots: z.coerce.number().int().positive("Total spots must be positive"),
  priceParking: z.coerce.number().nonnegative("Pricing must be non-negative"),
  pricePerHour: z.coerce.number().nonnegative("Hourly rate must be non-negative"),
  discount: z.coerce.number().nonnegative("Discount must be non-negative").default(0),
  startDateTime: z.string().trim().optional().nullable(),
  endDateTime: z.string().trim().optional().nullable(),
  amenities: z.array(z.string()).min(1, "Please select at least one amenity"),
  photos: z.array(fileSchema.or(z.string()))
    .min(1, "Please upload at least one photo")
    .max(consts.MAX_IMAGES, `You can upload at most ${consts.MAX_IMAGES} photos`)
    .superRefine((files, ctx) => {
      const seen = new Set<string>();
      files.forEach((file, index) => {
        if (file instanceof File) {
          const key = `${file.name}_${file.size}`;
          if (seen.has(key)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Duplicate image detected: ${file.name}`,
              path: [index],
            });
          }
          seen.add(key);
        }
      });
    }),
}).superRefine((data, ctx) => {
  if (data.startDateTime && data.endDateTime) {
    const start = new Date(data.startDateTime);
    const end = new Date(data.endDateTime);
    if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
      if (end <= start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Closing date/time must be after opening date/time",
          path: ['endDateTime'],
        });
      }
    }
  }
});

export type ParkingInput = z.infer<typeof parkingSchema>;
