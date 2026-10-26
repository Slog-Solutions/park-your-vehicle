import { z } from 'zod';
import { objectIdSchema } from '../common/objectId.js';

export const registerParkingSpaceSchema = z.object({
  title: z.string().min(1, { message: 'Title is required' }),
  description: z.string().optional(),
  location: z.union([z.string(), z.object({
    type: z.enum(['Point']),
    coordinates: z.array(z.coerce.number()).length(2)
  })]),
  address: z.string().min(1, { message: 'Address is required' }),
  pricePerHour: z.coerce.number().nonnegative().optional(),
  priceParking: z.coerce.number().nonnegative().optional(),
  availability: z.union([z.string(), z.object({
    start: z.string(),
    end: z.string()
  })]).optional(),
  totalSpots: z.coerce.number().int().positive().optional(),
  amenities: z.union([z.string(), z.array(z.string())]).optional(),
  pinkParking: z.coerce.boolean().optional(),
  parkingType: z.enum(['government', 'private', 'home']).default('private').optional(),
  discount: z.coerce.number().nonnegative().optional(),
  registrationType: z.string().optional(),
  startDateTime: z.string().optional(),
  endDateTime: z.string().optional(),
  pricing: z.union([z.string(), z.array(z.any()), z.object(z.any())]).optional(),
  pricingOverrides: z.union([z.string(), z.array(z.any())]).optional(),
  pricingOverride: z.union([z.string(), z.object(z.any())]).optional(),
  date: z.string().optional(),
  selectedDate: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  slotOverrides: z.union([z.string(), z.array(z.any())]).optional(),
  lateFeePerHour: z.coerce.number().nonnegative().optional(),
  vehicleSpots: z.union([z.string(), z.array(z.any())]).optional(),
  walkInReservePercent: z.coerce.number().min(10, { message: 'Reserve percentage cannot be less than 10%' }).max(100, { message: 'Reserve percentage cannot exceed 100%' }).optional()
});

export const updateParkingSpaceSchema = registerParkingSpaceSchema.partial();

export const getParkingSpaceAvailabilitySchema = z.object({
  params: z.object({
    id: objectIdSchema
  }).strict(),
  query: z.object({
    date: z.string().min(1, { message: 'Date is required' })
  })
});

export const getParkingSpaceByIdSchema = z.object({
  id: objectIdSchema
});

export const toggleOnlineStatusSchema = z.object({
  body: z.object({
    isOnline: z.coerce.boolean()
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const updateParkingSlotsSchema = z.object({
  body: z.object({
    slots: z.array(z.any()).optional(),
    vehicleSpots: z.union([z.array(z.any()), z.object(z.any())]).optional()
  }),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const updateReservePercentSchema = z.object({
  body: z.object({
    walkInReservePercent: z.coerce.number().min(10, { message: 'Reserve percentage cannot be less than 10%' }).max(100, { message: 'Reserve percentage cannot exceed 100%' })
  }).strict(),
  params: z.object({
    id: objectIdSchema
  }).strict()
});

export const deleteParkingSpaceSchema = z.object({
  id: objectIdSchema
});

export const getParkingSpacesQuerySchema = z.object({
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  radius: z.coerce.number().optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  onlyAvailable: z.string().optional(),
  rating: z.coerce.number().optional(),
  amenities: z.string().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  minDiscount: z.coerce.number().optional(),
  hasOffer: z.string().optional(),
  pinkParkingOnly: z.string().optional(),
  parkingType: z.string().optional(),
  vehicleType: z.string().optional()
});
