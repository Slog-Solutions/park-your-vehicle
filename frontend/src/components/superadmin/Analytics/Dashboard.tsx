import React, { useEffect, useState } from 'react';
import api from '../../../utils/api';
import { Filters } from './Filters';
import { KPISection } from './KPISection';
import { UserAnalytics } from './UserAnalytics';
import { BookingAnalytics } from './BookingAnalytics';
import { RevenueAnalytics } from './RevenueAnalytics';
import { OccupancyAnalytics } from './OccupancyAnalytics';
import { SearchAnalytics } from './SearchAnalytics';
import { DeviceAnalytics } from './DeviceAnalytics';
import { ErrorAnalytics } from './ErrorAnalytics';
import { SecurityAnalytics } from './SecurityAnalytics';
import { LiveFeed } from './LiveFeed';
import { ReplayList } from './ReplayList';
import { RetentionAnalytics } from './RetentionAnalytics';
import { UserPathAnalytics } from './UserPathAnalytics';
import { BarChart3, Users, Landmark, FileVideo, ShieldAlert, RefreshCw, ExternalLink, Calendar, GitCommit } from 'lucide-react';

export default function AnalyticsDashboard() {
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'users' | 'bookings' | 'revenue' | 'occupancy' | 'recordings' | 'security' | 'heatmaps' | 'retention' | 'paths'>('overview');
  const [timeRange, setTimeRange] = useState('7d');
  
  const [kpiData, setKpiData] = useState<any>(null);
  const [userData, setUserData] = useState<any>(null);
  const [bookingData, setBookingData] = useState<any>(null);
  const [revenueData, setRevenueData] = useState<any>(null);
  const [occupancyData, setOccupancyData] = useState<any>(null);
  const [replayData, setReplayData] = useState<any>([]);
  const [securityData, setSecurityData] = useState<any>([]);
  const [errorLogs, setErrorLogs] = useState<any>([]);
  const [liveEvents, setLiveEvents] = useState<any>([]);
  const [searchData, setSearchData] = useState<any>({ searchedLocations: [], cityDemand: [] });
  const [retentionData, setRetentionData] = useState<any>(null);
  const [pathsData, setPathsData] = useState<any>(null);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAllAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const [
        kpiRes, userRes, bookingRes, revRes, occRes, replayRes, secRes,
        errRes, liveRes, searchRes, retRes, pathsRes
      ] = await Promise.all([
        api.get('/admin/analytics/dashboard'),
        api.get('/admin/analytics/users'),
        api.get('/admin/analytics/bookings'),
        api.get('/admin/analytics/revenue'),
        api.get('/admin/analytics/occupancy'),
        api.get('/admin/analytics/replays'),
        api.get('/admin/analytics/security'),
        api.get('/admin/analytics/errors'),
        api.get('/admin/analytics/live'),
        api.get('/admin/analytics/searches'),
        api.get('/admin/analytics/retention'),
        api.get('/admin/analytics/paths')
      ]);

      setKpiData(kpiRes.data.kpis);
      setUserData(userRes.data);
      setBookingData(bookingRes.data);
      setRevenueData(revRes.data);
      setOccupancyData(occRes.data);
      setReplayData(replayRes.data.replays);
      setSecurityData(secRes.data.latestThreats);
      setErrorLogs(errRes.data.errorLogs);
      setLiveEvents(liveRes.data.liveEvents);
      setSearchData(searchRes.data);
      setRetentionData(retRes.data.retention);
      setPathsData(pathsRes.data.paths);
    } catch (err: any) {
      console.error('[Analytics] Failed to retrieve metrics:', err);
      setError(err.response?.data?.message || 'Failed to fetch analytics statistics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllAnalytics();
  }, [timeRange]);

  const renderActiveSubTab = () => {
    if (loading) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[40vh]">
          <RefreshCw className="w-8 h-8 text-purple-600 animate-spin mb-2" />
          <p className="text-sm font-semibold text-slate-500">Retrieving PostHog and MongoDB insights...</p>
        </div>
      );
    }

    if (error) {
      return (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-center my-6 text-sm text-red-700">
          <p className="font-bold">Error loading analytics data</p>
          <p className="mt-1">{error}</p>
          <button
            onClick={loadAllAnalytics}
            className="mt-3 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-colors"
          >
            Retry Fetching
          </button>
        </div>
      );
    }

    switch (activeSubTab) {
      case 'overview':
        return (
          <>
            <KPISection kpis={kpiData} />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                {occupancyData && (
                  <OccupancyAnalytics occupancyTrend={occupancyData.occupancyTrend} />
                )}
                <SearchAnalytics 
                  searchedLocations={searchData.searchedLocations} 
                  cityDemand={searchData.cityDemand} 
                />
              </div>
              <div>
                <LiveFeed liveEvents={liveEvents} />
              </div>
            </div>
          </>
        );
      case 'users':
        return userData && (
          <>
            <UserAnalytics growth={userData.growth} cohorts={userData.cohorts} />
            <DeviceAnalytics browserData={userData.browserData} deviceData={userData.deviceData} />
          </>
        );
      case 'bookings':
        return bookingData && (
          <BookingAnalytics
            trends={bookingData.trends}
            funnel={bookingData.funnel}
            latestBookings={bookingData.latestBookings}
          />
        );
      case 'revenue':
        return revenueData && (
          <RevenueAnalytics
            trends={revenueData.trends}
            latestPayments={revenueData.latestPayments}
            channelBreakdown={revenueData.channelBreakdown}
          />
        );
      case 'occupancy':
        return occupancyData && (
          <OccupancyAnalytics occupancyTrend={occupancyData.occupancyTrend} />
        );
      case 'recordings':
        return <ReplayList replays={replayData} />;
      case 'security':
        return (
          <>
            <SecurityAnalytics latestThreats={securityData} />
            <ErrorAnalytics errorLogs={errorLogs} />
          </>
        );
      case 'retention':
        return <RetentionAnalytics retention={retentionData} />;
      case 'paths':
        return <UserPathAnalytics paths={pathsData} />;
      case 'heatmaps':
        return renderHeatmapShortcuts();
      default:
        return null;
    }
  };

  const renderHeatmapShortcuts = () => {
    const heatmaps = [
      { name: 'Public Landing Page', path: '/' },
      { name: 'Search Parking Page', path: '/find' },
      { name: 'Booking Checkout Page', path: '/bookings' },
      { name: 'Space Details Page', path: '/parking-details/example' },
      { name: 'Seller Operator Dashboard', path: '/dashboard' },
      { name: 'Super Admin Control Center', path: '/super-admin' }
    ];

    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-6">
        <h3 className="text-base font-bold text-slate-800 mb-2 flex items-center">
          <RefreshCw className="w-5 h-5 mr-2 text-purple-600" />
          Launch PostHog Heatmap Toolbar
        </h3>
        <p className="text-sm text-slate-500 mb-6">
          PostHog Heatmaps are overlayed on your live application. Click any shortcut below to open the path in a new tab with the PostHog Toolbar enabled.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {heatmaps.map((hm, idx) => (
            <a
              key={idx}
              href={`${window.location.origin}${hm.path}#_posthog_toolbar=true`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between p-4 rounded-xl border border-slate-100 hover:border-purple-200 bg-slate-50/50 hover:bg-purple-50/10 transition-all group"
            >
              <div>
                <p className="font-bold text-slate-800 group-hover:text-purple-700 transition-colors">{hm.name}</p>
                <code className="text-xs text-slate-400 mt-1 block">{hm.path}</code>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-purple-600 transition-colors" />
            </a>
          ))}
        </div>
      </div>
    );
  };

  const subTabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'users', label: 'User Cohorts', icon: Users },
    { id: 'bookings', label: 'Bookings Funnel', icon: Landmark },
    { id: 'revenue', label: 'Financials', icon: Landmark },
    { id: 'recordings', label: 'Session Replay', icon: FileVideo },
    { id: 'security', label: 'Security & Warnings', icon: ShieldAlert },
    { id: 'retention', label: 'User Retention', icon: Calendar },
    { id: 'paths', label: 'User Paths', icon: GitCommit },
    { id: 'heatmaps', label: 'Heatmaps', icon: RefreshCw }
  ];

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">PostHog Analytics Center</h1>
          <p className="text-sm text-slate-500 mt-1">Platform operations, conversions, and behavioral diagnostics</p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={loadAllAnalytics}
            className="flex items-center text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-3.5 py-2.5 rounded-lg border border-purple-200 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
            Sync Metrics
          </button>
          <Filters timeRange={timeRange} setTimeRange={setTimeRange} />
        </div>
      </div>

      {/* Sub-tabs menu */}
      <div className="flex flex-wrap gap-2 mb-6 border-b border-slate-200 pb-4">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`flex items-center px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                activeSubTab === tab.id
                  ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/20'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 mr-2" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        {renderActiveSubTab()}
      </div>
    </div>
  );
}
