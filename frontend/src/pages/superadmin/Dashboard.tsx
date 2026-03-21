import React from "react";

export default function Dashboard() {
  return (
    <div className="p-4">
      
      <h1 className="text-2xl font-bold text-purple-700">
        Dashboard
      </h1>

      <p className="text-gray-600 mt-2 mb-4">
        Overview of system analytics hello
      </p>

      {/* 🔥 Tableau Embed */}
      <div className="w-full h-[80vh] rounded-xl overflow-hidden shadow-lg border">
<iframe
  src="https://public.tableau.com/views/ParkingBookingAnalysis/Dashboard12?:showVizHome=no&:embed=true"
  width="100%"
  height="100%"
  frameBorder="0"
  allowFullScreen
/>
      </div>

    </div>
  );
}