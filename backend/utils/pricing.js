// Pure pricing calculations shared by routes/payment.js — extracted so they can be
// unit-tested without importing the whole route file (which initializes Razorpay/Express).

export const calculateFee = (fee) => {
  if (!fee) {
    return {
      originalAmount: 0,
      discountType: "flat",
      discountValue: 0,
      discountAmount: 0,
      finalAmount: 0,
    };
  }

  const originalAmount = fee.amount;

  let discountAmount = 0;

  if (fee.discountType === "percentage") {
    discountAmount = (originalAmount * fee.discountValue) / 100;
  } else {
    discountAmount = fee.discountValue;
  }

  const finalAmount = Math.max(0, originalAmount - discountAmount);

  return {
    originalAmount: Number(originalAmount.toFixed(2)),
    discountType: fee.discountType,
    discountValue: fee.discountValue,
    discountAmount: Number(discountAmount.toFixed(2)),
    finalAmount: Number(finalAmount.toFixed(2)),
  };
};

export const calculatePrice = ({
  parking,
  vehicleType,
  durationType,
  startTime,
  endTime,
  passType
}) => {
  const pricing = parking.pricing || {};
  const hours = Math.max(
    1,
    Math.ceil((new Date(endTime) - new Date(startTime)) / (1000 * 60 * 60))
  );
  const days = Math.ceil(hours / 24);

  if (durationType === "hourly") {
    const slabs = pricing?.hourly?.[vehicleType]?.slabs;
    if (slabs && slabs.length > 0) {
      let total = 0;
      for (const slab of slabs) {
        if (hours > slab.fromHour) {
          const applicable = Math.min(hours, slab.toHour) - slab.fromHour;
          total += slab.type === "fixed" ? slab.price : applicable * slab.price;
        }
      }
      if (total > 0) return total;
    }
  }

  if (durationType === "day") {
    const price = pricing?.day?.[vehicleType];
    if (price) return price * days;
  }

  if (durationType === "pass") {
    const price = pricing?.pass?.[passType]?.[vehicleType];
    if (price) return price;
  }

  return hours * (parking.pricePerHour || parking.priceParking || 0);
};
