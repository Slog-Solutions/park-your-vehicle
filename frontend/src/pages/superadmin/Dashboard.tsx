import React from "react";

export default function Dashboard() {
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold text-purple-700">Dashboard</h1>

      <div className="w-full h-[80vh] rounded-xl overflow-hidden shadow-lg border">
<iframe title="parkingdashboard"
width="1140"
height="541.25"
src="https://app.powerbi.com/reportEmbed?reportId=..."
frameborder="0"
allowFullScreen="true">
</iframe>
      </div>
    </div>
  );
}