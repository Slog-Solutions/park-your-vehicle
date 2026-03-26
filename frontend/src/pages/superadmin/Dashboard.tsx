import React, { useEffect } from "react";

export default function Dashboard() {
  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://public.tableau.com/javascripts/api/viz_v1.js";
    script.async = true;

    const container = document.getElementById("tableauViz");
    if (container) {
      container.innerHTML = `
        <object class="tableauViz" width="100%" height="600">
          <param name="host_url" value="https://public.tableau.com/" />
          <param name="embed_code_version" value="3" />
          <param name="path" value="views/ParkingAnalysisDashboard_17744593909980/ParkingAnalysisDashboard" />
          <param name="toolbar" value="yes" />
          <param name="tabs" value="yes" />
        </object>
      `;
      container.appendChild(script);
    }
  }, []);

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold text-purple-700">Dashboard</h1>

      <div
        id="tableauViz"
        className="w-full h-[80vh] rounded-xl overflow-hidden shadow-lg border"
      ></div>
    </div>
  );
}