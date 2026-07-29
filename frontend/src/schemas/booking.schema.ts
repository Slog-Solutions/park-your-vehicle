import { z } from 'zod';
import { requiredString } from '@/schemas/common.schema';

export const bookingSchema = z.object({
  bookingDate: requiredString("Booking date is required"),
  entryTime: requiredString("Entry time is required"),
  exitTime: requiredString("Exit time is required"),
}).superRefine((data, ctx) => {
  if (data.entryTime && data.exitTime) {
    const [entryHour, entryMin] = data.entryTime.split(':').map(Number);
    const [exitHour, exitMin] = data.exitTime.split(':').map(Number);
    
    if (!isNaN(entryHour) && !isNaN(entryMin) && !isNaN(exitHour) && !isNaN(exitMin)) {
      const entryTotal = entryHour * 60 + entryMin;
      const exitTotal = exitHour * 60 + exitMin;
      if (exitTotal <= entryTotal) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Exit time must be after entry time",
          path: ['exitTime'],
        });
      }
    }
  }
});

export type BookingInput = z.infer<typeof bookingSchema>;
