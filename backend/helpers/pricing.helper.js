// backend/helpers/pricing.helper.js
/**
 * Authoritative pricing calculation helper for ParkYourVehicle.
 * Resolves active pricing (including date range / day of week pricingOverrides),
 * hourly slabs, daily rates, and pass rates.
 */
export const calculatePrice = ({
  parking,
  vehicleType,
  durationType,
  startTime,
  endTime,
  passType
}) => {
  // =====================
  // RESOLVE ACTIVE PRICING (base or override)
  // pricingOverrides: [{ type: 'date_range'|'day_of_week', startDateTime, endDateTime, daysOfWeek, pricing }]
  // =====================
  const basePricing = parking.pricing || {};
  let activePricing = { ...basePricing };
  const overrides = parking.pricingOverrides || [];
  const bookingStart = new Date(startTime);
  const startDay = bookingStart.getDay(); // 0=Sun

  for (const override of overrides) {
    let matched = false;
    if (override.type === 'day_of_week' && override.daysOfWeek?.includes(startDay)) matched = true;
    if (override.type === 'date_range' && override.startDateTime && override.endDateTime) {
      const from = new Date(override.startDateTime);
      const to = new Date(override.endDateTime);
      if (bookingStart >= from && bookingStart <= to) matched = true;
    }
    if (matched && override.pricing) {
      activePricing = {
        hourly: override.pricing.hourly ?? basePricing.hourly,
        day:    override.pricing.day    ?? basePricing.day,
        pass:   override.pricing.pass   ?? basePricing.pass,
      };
      break;
    }
  }

  const hours = Math.max(
    1,
    Math.ceil((new Date(endTime) - new Date(startTime)) / (1000 * 60 * 60))
  );

  const days = Math.ceil(hours / 24);

  // =====================
  // HOURLY
  // =====================
  if (durationType === "hourly") {
    const slabs = activePricing?.hourly?.[vehicleType]?.slabs;

    if (slabs && slabs.length > 0) {
      let total = 0;

      for (const slab of slabs) {
        if (hours > slab.fromHour) {
          const applicable = Math.min(hours, slab.toHour) - slab.fromHour;

          if (slab.type === "fixed") {
            total += slab.price;
          } else {
            // 'increment' = per-hour within this band
            total += applicable * slab.price;
          }
        }
      }

      if (total > 0) return total;
    }

    const vtPricing = activePricing?.hourly?.[vehicleType];
    if (typeof vtPricing?.rate === 'number' && vtPricing.rate > 0) {
      return vtPricing.rate * hours;
    }
  }

  // =====================
  // DAY
  // =====================
  if (durationType === "day") {
    const price = activePricing?.day?.[vehicleType] ?? (typeof activePricing?.day?.rate === 'number' ? activePricing.day.rate : undefined);
    if (price) return price * days;
  }

  // =====================
  // PASS
  // =====================
  if (durationType === "pass") {
    const price = activePricing?.pass?.[passType]?.[vehicleType];
    if (price) return price;
  }

  // No pricing configured for this vehicle type / duration type
  return 0;
};

export default { calculatePrice };
