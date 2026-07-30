import React from 'react';
import { Search, MapPin, Landmark } from 'lucide-react';

interface LocationItem {
  location: string;
  queries: number;
  conversion?: string;
}

interface CityItem {
  city: string;
  count: number;
}

interface SearchAnalyticsProps {
  searchedLocations?: LocationItem[];
  cityDemand?: CityItem[];
}

export const SearchAnalytics: React.FC<SearchAnalyticsProps> = ({ searchedLocations = [], cityDemand = [] }) => {
  const getDemandLabel = (count: number) => {
    if (count > 50) return { label: 'High Demand', style: 'text-indigo-700 bg-indigo-50' };
    if (count > 20) return { label: 'Moderate', style: 'text-emerald-700 bg-emerald-50' };
    return { label: 'Stable', style: 'text-slate-500 bg-slate-50' };
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
      {/* Most Searched Locations */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Search className="w-5 h-5 mr-2 text-purple-600" />
          Top Searched Locations
        </h3>
        {searchedLocations.length === 0 ? (
          <div className="flex items-center justify-center h-48 text-sm text-slate-400 font-medium">
            No search location logs recorded.
          </div>
        ) : (
          <div className="space-y-3">
            {searchedLocations.map((loc, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                <div className="flex items-center overflow-hidden mr-2">
                  <MapPin className="w-4 h-4 mr-2.5 text-slate-400 shrink-0" />
                  <span className="text-sm font-semibold text-slate-700 truncate">{loc.location}</span>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-slate-800">{loc.queries} checks</p>
                  {loc.conversion && loc.conversion !== 'N/A' && (
                    <p className="text-xs text-slate-400">Conv: {loc.conversion}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Regional Parking Demand Map List */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center">
          <Landmark className="w-5 h-5 mr-2 text-purple-600" />
          Parking Demand by City
        </h3>
        {cityDemand.length === 0 ? (
          <div className="flex items-center justify-center h-48 text-sm text-slate-400 font-medium">
            No regional city queries logged.
          </div>
        ) : (
          <div className="space-y-3">
            {cityDemand.map((cityObj, idx) => {
              const labelConfig = getDemandLabel(cityObj.count);
              return (
                <div key={idx} className="flex items-center justify-between p-3 border-b border-slate-100 last:border-0">
                  <span className="text-sm font-semibold text-slate-700 capitalize">{cityObj.city}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-500">{cityObj.count} queries</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${labelConfig.style}`}>
                      {labelConfig.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
