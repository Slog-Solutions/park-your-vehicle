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
{/* <iframe
  src="https://app.powerbi.com/links/GiqGVT30nc?ctid=1490b17d-5dc9-4cbf-aeba-a2e854f521b8&pbi_source=linkShare"
  width="100%"
  height="100%"
  frameBorder="0"
  allowFullScreen
/> */}

<iframe  className="py-3"
title="parkingdashboard" 
width="1140"
 height="541.25"
  src="https://app.powerbi.com/reportEmbed?reportId=dc2dcef7-ccf1-4f0a-a148-276d447e5bb2&autoAuth=true&ctid=1490b17d-5dc9-4cbf-aeba-a2e854f521b8"
   frameborder="0"
    allowFullScreen="true">

    </iframe>
      </div>

    </div>
  );
}