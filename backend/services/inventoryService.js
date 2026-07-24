export function getCapacity(parking, vehicleType) {
  if (!parking) return 0;
  
  if (vehicleType && parking.vehicleSpots && parking.vehicleSpots[vehicleType] !== undefined) {
    return Number(parking.vehicleSpots[vehicleType]);
  }

  // Fallback to total spots
  return Number(parking.totalSpots ?? 1);
}
