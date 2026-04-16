import React, { useEffect, useState } from "react";
import api from "../../utils/api";
import { useNavigate } from "react-router-dom";
 // adjust path if needed

interface Space {
  _id: string;
  title: string;
  address: {
    street: string;
    city: string;
    state: string;
  };
  totalSpots: number;
  availableSpots: number;
}

const WalkInBooking = ({onSelectSpace}) => {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate()

  useEffect(() => {
    fetchSpaces();
  }, []);

  const fetchSpaces = async () => {
    try {
      const res = await api.get("/parking/my-spaces");
      setSpaces(res.data || []);
    } catch (err) {
      console.error("Error fetching spaces", err);
    } finally {
      setLoading(false);
    }
  };

  const getBookedPercentage = (total: number, available: number) => {
    const booked = total - available;
    return total === 0 ? 0 : Math.round((booked / total) * 100);
  };

  if (loading) {
    return <div className="p-6 text-center">Loading spaces...</div>;
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <h2 className="text-2xl font-bold mb-6">Walk-in Booking</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {spaces.map((space) => {
          const percentage = getBookedPercentage(
            space.totalSpots,
            space.availableSpots
          );

          const radius = 40;
          const stroke = 6;
          const normalizedRadius = radius - stroke * 0.5;
          const circumference = normalizedRadius * 2 * Math.PI;
          const strokeDashoffset =
            circumference - (percentage / 100) * circumference;

          return (
            <div
              key={space._id}
                onClick={() => onSelectSpace(space._id)}
              className="bg-white dark:bg-gray-900 rounded-xl shadow-md hover:shadow-xl transition-all duration-300 transform hover:-translate-y-2 p-5"
            >
              {/* Title */}
              <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                {space.title}
              </h3>

              {/* Address */}
              <p className="text-sm text-gray-500 mt-1">
                {space.address.street}, {space.address.city},{" "}
                {space.address.state}
              </p>

              {/* Stats */}
              <div className="flex justify-between mt-4 text-sm">
                <span>Total: {space.totalSpots}</span>
                <span className="text-green-600">
                  Available: {space.availableSpots}
                </span>
              </div>

              {/* Circular Graph */}
              <div className="flex justify-center mt-6">
                <svg height={radius * 2} width={radius * 2}>
                  <circle
                    stroke="#e5e7eb"
                    fill="transparent"
                    strokeWidth={stroke}
                    r={normalizedRadius}
                    cx={radius}
                    cy={radius}
                  />
                  <circle
                    stroke="#6366f1"
                    fill="transparent"
                    strokeWidth={stroke}
                    strokeDasharray={`${circumference} ${circumference}`}
                    style={{ strokeDashoffset }}
                    strokeLinecap="round"
                    r={normalizedRadius}
                    cx={radius}
                    cy={radius}
                  />
                  <text
                    x="50%"
                    y="50%"
                    textAnchor="middle"
                    dy=".3em"
                    className="text-sm fill-gray-700 dark:fill-white"
                  >
                    {percentage}%
                  </text>
                </svg>
              </div>

              {/* Footer */}
              <div className="mt-4 text-center text-xs text-gray-400">
                Booked: {space.totalSpots - space.availableSpots}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default WalkInBooking;