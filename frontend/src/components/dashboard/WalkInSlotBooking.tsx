import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../../utils/api";

const WalkInSlotBooking = ({ id }: any) => {
 

  const [space, setSpace] = useState<any>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [vehicleType, setVehicleType] = useState("twoWheeler");
  const [pricingType, setPricingType] = useState("hourly");

  useEffect(() => {
    fetchSpace();
  }, []);

  const fetchSpace = async () => {
    try {
      const res = await api.get(`/parking/${id}`);
      setSpace(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  if (!space) return <div className="p-6">Loading...</div>;

  const totalSlots = space.totalSpots;
  const bookedSlots = totalSlots - space.availableSpots;

  // Dummy booked slots (replace with real backend later)
  const bookedArray = Array.from({ length: bookedSlots }, (_, i) => i);

  const getPrice = () => {
    if (pricingType === "hourly") {
      return (
        space.pricing.hourly?.[vehicleType]?.slabs?.[0]?.price || 0
      );
    }
    if (pricingType === "day") {
      return space.pricing.day?.[vehicleType] || 0;
    }
    if (pricingType === "weekly") {
      return space.pricing.pass?.weekly?.[vehicleType] || 0;
    }
    if (pricingType === "monthly") {
      return space.pricing.pass?.monthly?.[vehicleType] || 0;
    }
    return 0;
  };

  const handleBooking = async () => {
    if (selectedSlot === null) {
      alert("Select a slot");
      return;
    }

    try {
      await api.post("/walkin-booking", {
        parkingId: id,
        slot: selectedSlot,
        vehicleType,
        pricingType,
        price: getPrice(),
      });

      alert("Booking successful 🚀");
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Title */}
      <h2 className="text-2xl font-bold mb-4">{space.title}</h2>
      <p className="text-gray-500 mb-6">
        {space.address.street}, {space.address.city}
      </p>

      {/* SLOT GRID */}
      <div className="grid grid-cols-6 gap-3 mb-8">
        {Array.from({ length: totalSlots }).map((_, index) => {
          const isBooked = bookedArray.includes(index);

          return (
            <div
              key={index}
              onClick={() => !isBooked && setSelectedSlot(index)}
              className={`
                h-12 flex items-center justify-center rounded-lg cursor-pointer text-sm font-semibold
                ${isBooked
                  ? "bg-red-400 text-white cursor-not-allowed"
                  : selectedSlot === index
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-200 hover:bg-indigo-200"}
              `}
            >
              {index + 1}
            </div>
          );
        })}
      </div>

      {/* VEHICLE TYPE */}
      <div className="mb-4">
        <h3 className="font-semibold mb-2">Vehicle Type</h3>
        <div className="flex gap-3">
          {["twoWheeler", "fourWheeler", "heavyWheeler"].map((type) => (
            <button
              key={type}
              onClick={() => setVehicleType(type)}
              className={`px-4 py-2 rounded-lg ${
                vehicleType === type
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-200"
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* PRICING TYPE */}
      <div className="mb-4">
        <h3 className="font-semibold mb-2">Pricing</h3>
        <div className="flex gap-3">
          {["hourly", "day", "weekly", "monthly"].map((type) => (
            <button
              key={type}
              onClick={() => setPricingType(type)}
              className={`px-4 py-2 rounded-lg ${
                pricingType === type
                  ? "bg-green-600 text-white"
                  : "bg-gray-200"
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* PRICE DISPLAY */}
      <div className="mb-6 text-lg font-bold">
        Price: ₹{getPrice()}
      </div>

      {/* BOOK BUTTON */}
      <button
        onClick={handleBooking}
        className="w-full bg-indigo-600 text-white py-3 rounded-lg hover:bg-indigo-700 transition"
      >
        Confirm Booking
      </button>
    </div>
  );
};

export default WalkInSlotBooking;