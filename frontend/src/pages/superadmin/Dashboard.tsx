import React from "react";

export default function Dashboard() {
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold text-purple-700">Dashboard</h1>

      <div className="w-full h-[80vh] rounded-xl overflow-hidden shadow-lg border">
<iframe
  title="parkingdashboard"
  className="w-full h-full"
  src="https://public.tableau.com/views/ParkingAnalysisDashboard1/Dashboard2?:embed=true&:showVizHome=no"
  frameBorder="0"
  allowFullScreen
></iframe>
      </div>
    </div>
  );
}