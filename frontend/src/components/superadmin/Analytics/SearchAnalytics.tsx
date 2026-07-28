import React from 'react';
import { Search, MapPin, Landmark } from 'lucide-react';

export const SearchAnalytics: React.FC = () => {
  const searchedLocations = [
    { location: 'ISBT Dehradun Terminal', queries: 245, conversion: '32.4%' },
    { location: 'Pacific Mall Rajpur Road', queries: 198, conversion: '28.6%' },
    { location: 'Dehradun Railway Station', queries: 176, conversion: '40.2%' },
    { location: 'Mall Road Mussoorie', queries: 142, conversion: '22.5%' },
    { location: 'Clock Tower Dehradun', queries: 120, conversion: '26.8%' }
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
      {/* Most Searched Locations */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Search className="w-5 h-5 mr-2 text-purple-600" />
          Top Searched Locations
        </h3>
        <div className="space-y-3">
          {searchedLocations.map((loc, idx) => (
            <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
              <div className="flex items-center">
                <MapPin className="w-4 h-4 mr-2.5 text-slate-400" />
                <span className="text-sm font-semibold text-slate-700">{loc.location}</span>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-slate-800">{loc.queries} checks</p>
                <p className="text-xs text-slate-400">Conv: {loc.conversion}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Regional Parking Demand Map List */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Landmark className="w-5 h-5 mr-2 text-purple-600" />
          Parking Demand by City
        </h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 border-b border-slate-100">
            <span className="text-sm font-semibold text-slate-700">Dehradun</span>
            <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">High Demand</span>
          </div>
          <div className="flex items-center justify-between p-3 border-b border-slate-100">
            <span className="text-sm font-semibold text-slate-700">Delhi NCR</span>
            <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">High Demand</span>
          </div>
          <div className="flex items-center justify-between p-3 border-b border-slate-100">
            <span className="text-sm font-semibold text-slate-700">Mussoorie</span>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">Moderate</span>
          </div>
          <div className="flex items-center justify-between p-3">
            <span className="text-sm font-semibold text-slate-700">Noida</span>
            <span className="text-xs font-bold text-slate-500 bg-slate-50 px-2 py-0.5 rounded-full">Stable</span>
          </div>
        </div>
      </div>
    </div>
  );
};
