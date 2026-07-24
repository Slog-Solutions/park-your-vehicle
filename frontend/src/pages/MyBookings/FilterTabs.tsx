import React from 'react';
import { motion } from 'framer-motion';

export type FilterType = 'all' | 'active' | 'upcoming' | 'completed' | 'cancelled' | 'passes';

interface FilterTabsProps {
  activeTab: FilterType;
  onTabChange: (tab: FilterType) => void;
  counts: Record<FilterType, number>;
}

const TABS: { id: FilterType; label: string; icon: string }[] = [
  { id: 'all', label: 'All', icon: '📋' },
  { id: 'active', label: 'Active', icon: '🟢' },
  { id: 'upcoming', label: 'Upcoming', icon: '⏳' },
  { id: 'completed', label: 'Completed', icon: '✅' },
  { id: 'cancelled', label: 'Cancelled', icon: '❌' },
  { id: 'passes', label: 'Passes', icon: '🎫' },
];

export const FilterTabs: React.FC<FilterTabsProps> = ({ activeTab, onTabChange, counts }) => {
  return (
    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        const count = counts[tab.id] || 0;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`relative flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition shadow-xs whitespace-nowrap ${
              isActive
                ? 'bg-emerald-600 text-white shadow-emerald-200'
                : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200/80'
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
            {count > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            )}
            {isActive && (
              <motion.div
                layoutId="activeTabUnderline"
                className="absolute inset-0 rounded-2xl border-2 border-emerald-500 pointer-events-none"
              />
            )}
          </button>
        );
      })}
    </div>
  );
};

export default FilterTabs;
