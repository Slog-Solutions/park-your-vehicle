import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Map, { Marker, Popup } from 'react-map-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import {
  Shield,
  MapPin,
  Clock,
  Users,
  Car,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Activity,
  Navigation,
  Radio,
  ChevronDown,
  Filter,
  TrendingUp,
} from 'lucide-react';
import api from '../utils/api';
import { env } from '../config/env';
import { useAuth } from '../context/AuthContext';
import { useOfficerGPS } from '../hooks/useOfficerGPS';

interface VehicleBreakdown {
  total: number;
  available: number;
  occupied: number;
}

interface ParkingSpaceMetric {
  _id: string;
  title: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
  };
  location: {
    coordinates: [number, number]; // [lng, lat]
  };
  totalSpots: number;
  availableSpots: number;
  occupiedSpots: number;
  capacityPercent: number;
  vehicleBreakdown: {
    twoWheeler?: VehicleBreakdown;
    fourWheeler?: VehicleBreakdown;
    heavyWheeler?: VehicleBreakdown;
  };
  estimatedFullMinutes: number | null;
  statusText: string;
  recentFillRatePerHour: number;
  pinkParking?: boolean;
  parkingType?: string;
}

interface Officer {
  _id: string;
  name: string;
  email: string;
  phone: string;
  badgeId?: string | null;
  status: 'available' | 'patrolling' | 'busy' | 'offline';
  lastLocation: {
    coordinates: [number, number];
  };
  lastLocationAt: string | null;
}

const OFFICER_STATUS_COLORS: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  available: {
    bg: 'bg-emerald-500/20 border-emerald-500/30',
    text: 'text-emerald-400',
    dot: 'bg-emerald-500',
    label: 'Available',
  },
  patrolling: {
    bg: 'bg-amber-500/20 border-amber-500/30',
    text: 'text-amber-400',
    dot: 'bg-amber-500',
    label: 'Patrolling',
  },
  busy: {
    bg: 'bg-rose-500/20 border-rose-500/30',
    text: 'text-rose-400',
    dot: 'bg-rose-500',
    label: 'Busy',
  },
  offline: {
    bg: 'bg-slate-700/50 border-slate-600',
    text: 'text-slate-400',
    dot: 'bg-slate-500',
    label: 'Offline',
  },
};

export default function PoliceDashboard() {
  const { user } = useAuth() as any;
  const [parkings, setParkings] = useState<ParkingSpaceMetric[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [myStatus, setMyStatus] = useState<string>('available');
  const [statusDropdownOpen, setStatusDropdownOpen] = useState<boolean>(false);
  const [filterMode, setFilterMode] = useState<'all' | 'critical' | 'filling'>('all');

  // Map state
  const [mapStyle, setMapStyle] = useState<string>('mapbox://styles/mapbox/streets-v11');
  const [viewState, setViewState] = useState({
    longitude: 78.0322,
    latitude: 30.3165,
    zoom: 12,
  });
  const [selectedParking, setSelectedParking] = useState<ParkingSpaceMetric | null>(null);
  const [selectedOfficer, setSelectedOfficer] = useState<Officer | null>(null);

  // Enable smart GPS polling
  useOfficerGPS(true);

  // Live clock
  const [currentTime, setCurrentTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchDashboardData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [parkingRes, officerRes] = await Promise.all([
        api.get('/police/dashboard'),
        api.get('/police/officers'),
      ]);

      if (parkingRes.data?.success) {
        const fetchedParkings: ParkingSpaceMetric[] = parkingRes.data.data || [];
        setParkings(fetchedParkings);

        // Center map on first parking if available on initial load
        if (!isRefresh && fetchedParkings.length > 0 && fetchedParkings[0].location?.coordinates) {
          const [lng, lat] = fetchedParkings[0].location.coordinates;
          if (lng !== 0 && lat !== 0) {
            setViewState((prev) => ({ ...prev, longitude: lng, latitude: lat }));
          }
        }
      }

      if (officerRes.data?.success) {
        const fetchedOfficers: Officer[] = officerRes.data.data || [];
        setOfficers(fetchedOfficers);

        // Find my status
        if (user?._id) {
          const me = fetchedOfficers.find((o) => o._id === user._id);
          if (me && me.status) {
            setMyStatus(me.status);
          }
        }
      }
    } catch (err) {
      console.error('[PoliceDashboard] Error loading data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetchDashboardData();
    // Auto-refresh metrics every 30 seconds
    const interval = setInterval(() => {
      fetchDashboardData(true);
    }, 30000);
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  const handleStatusChange = async (newStatus: string) => {
    setStatusDropdownOpen(false);
    setMyStatus(newStatus);
    try {
      await api.patch('/police/status', { status: newStatus });
      fetchDashboardData(true);
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  // Filter parkings
  const filteredParkings = useMemo(() => {
    if (filterMode === 'critical') {
      return parkings.filter((p) => p.capacityPercent >= 85);
    }
    if (filterMode === 'filling') {
      return parkings.filter((p) => p.estimatedFullMinutes !== null && p.estimatedFullMinutes <= 45);
    }
    return parkings;
  }, [parkings, filterMode]);

  // Compute summary stats
  const summaryStats = useMemo(() => {
    const totalMonitored = parkings.length;
    const avgOccupancy =
      totalMonitored > 0
        ? Math.round(parkings.reduce((sum, p) => sum + p.capacityPercent, 0) / totalMonitored)
        : 0;
    const criticalCount = parkings.filter((p) => p.capacityPercent >= 85).length;
    const onlineOfficers = officers.filter((o) => o.status !== 'offline').length;

    return {
      totalMonitored,
      avgOccupancy,
      criticalCount,
      onlineOfficers,
    };
  }, [parkings, officers]);

  const formatLastSeen = (timestamp: string | null) => {
    if (!timestamp) return 'Never';
    const diffSeconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
    if (diffSeconds < 60) return 'Just now';
    const minutes = Math.floor(diffSeconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-slate-400 font-medium">Initializing Traffic Command Center...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Command Bar */}
      <header className="bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border-b border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4 shadow-xl sticky top-0 z-40 backdrop-blur-md bg-opacity-95">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-blue-600/20 border border-blue-500/40 rounded-xl shadow-inner">
            <Shield className="w-7 h-7 text-blue-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              Traffic Command Center
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
                POLICE OPS
              </span>
            </h1>
            <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })} • Live Telemetry
            </p>
          </div>
        </div>

        {/* Action Controls & My Status */}
        <div className="flex items-center space-x-4">
          {/* Status Dropdown */}
          <div className="relative">
            <button
              onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium border transition-all shadow-md ${
                OFFICER_STATUS_COLORS[myStatus]?.bg || OFFICER_STATUS_COLORS.available.bg
              } ${OFFICER_STATUS_COLORS[myStatus]?.text || OFFICER_STATUS_COLORS.available.text}`}
            >
              <span className={`w-2.5 h-2.5 rounded-full animate-pulse ${OFFICER_STATUS_COLORS[myStatus]?.dot || 'bg-emerald-500'}`} />
              <span>Status: {OFFICER_STATUS_COLORS[myStatus]?.label || 'Available'}</span>
              <ChevronDown className="w-4 h-4 ml-1 opacity-70" />
            </button>

            {statusDropdownOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-1.5 z-50 backdrop-blur-lg">
                {Object.entries(OFFICER_STATUS_COLORS).map(([key, config]) => (
                  <button
                    key={key}
                    onClick={() => handleStatusChange(key)}
                    className="w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 hover:bg-slate-800 transition-colors"
                  >
                    <span className={`w-2 h-2 rounded-full ${config.dot}`} />
                    <span className={config.text}>{config.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Manual Refresh */}
          <button
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-300 hover:text-white transition-all shadow-md disabled:opacity-50"
            title="Refresh telemetry"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Summary Metrics Banner */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-6 border-b border-slate-800/80 bg-slate-900/40">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-lg backdrop-blur-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Parkings</p>
            <p className="text-3xl font-bold text-white mt-1">{summaryStats.totalMonitored}</p>
          </div>
          <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl">
            <Car className="w-6 h-6 text-blue-400" />
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-lg backdrop-blur-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Avg Occupancy</p>
            <p className="text-3xl font-bold text-white mt-1">{summaryStats.avgOccupancy}%</p>
          </div>
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
            <Activity className="w-6 h-6 text-emerald-400" />
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-lg backdrop-blur-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Near Full (&gt;85%)</p>
            <p className="text-3xl font-bold text-rose-400 mt-1">{summaryStats.criticalCount}</p>
          </div>
          <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl">
            <AlertTriangle className="w-6 h-6 text-rose-400 animate-pulse" />
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-lg backdrop-blur-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Officers Online</p>
            <p className="text-3xl font-bold text-white mt-1">{summaryStats.onlineOfficers}</p>
          </div>
          <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl">
            <Users className="w-6 h-6 text-purple-400" />
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 p-6">
        {/* Left 2 Columns: Live Map & Officer Roster */}
        <div className="lg:col-span-2 flex flex-col space-y-6">
          {/* Mapbox Command Map */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl h-[450px] relative">
            {/* Map Style Selector */}
            <div className="absolute top-4 right-4 z-10 flex bg-slate-900/90 backdrop-blur border border-slate-700 rounded-lg p-1 shadow-lg space-x-1">
              <button
                onClick={() => setMapStyle('mapbox://styles/mapbox/streets-v11')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/streets-v11'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🗺️ Streets
              </button>
              <button
                onClick={() => setMapStyle('mapbox://styles/mapbox/dark-v11')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/dark-v11'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🌙 Dark
              </button>
              <button
                onClick={() => setMapStyle('mapbox://styles/mapbox/satellite-streets-v12')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/satellite-streets-v12'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🛰️ Satellite
              </button>
            </div>

            <Map
              {...viewState}
              onMove={(evt) => setViewState(evt.viewState)}
              style={{ width: '100%', height: '100%' }}
              mapStyle={mapStyle}
              mapboxAccessToken={env.MAPBOX_TOKEN || 'pk.eyJ1IjoicGFya2Vhc2UxIiwiYSI6ImNtNGN1M3pmZzBkdWoya3M4OGFydjgzMzUifQ.wbsW51a7zFMq0yz0SeV6_A'}
            >
              {/* Parking Markers */}
              {parkings.map((space) => {
                const [lng, lat] = space.location?.coordinates || [0, 0];
                if (!lng || !lat) return null;

                const isCritical = space.capacityPercent >= 85;
                const markerColor =
                  space.capacityPercent >= 85
                    ? 'bg-rose-600 border-rose-300'
                    : space.capacityPercent >= 60
                    ? 'bg-amber-500 border-amber-200'
                    : 'bg-emerald-600 border-emerald-300';

                return (
                  <Marker
                    key={`parking-${space._id}`}
                    longitude={lng}
                    latitude={lat}
                    anchor="center"
                    onClick={(e) => {
                      e.originalEvent.stopPropagation();
                      setSelectedParking(space);
                      setSelectedOfficer(null);
                    }}
                  >
                    <div
                      className={`w-7 h-7 rounded-full border-2 shadow-lg flex items-center justify-center cursor-pointer transition-transform hover:scale-125 ${markerColor} ${
                        isCritical ? 'animate-pulse' : ''
                      }`}
                    >
                      <span className="text-[10px] font-bold text-white">{space.capacityPercent}%</span>
                    </div>
                  </Marker>
                );
              })}

              {/* Officer Markers */}
              {officers.map((off) => {
                const [lng, lat] = off.lastLocation?.coordinates || [0, 0];
                if (!lng || !lat || (lng === 0 && lat === 0)) return null;

                const statusConfig = OFFICER_STATUS_COLORS[off.status] || OFFICER_STATUS_COLORS.available;

                return (
                  <Marker
                    key={`officer-${off._id}`}
                    longitude={lng}
                    latitude={lat}
                    anchor="center"
                    onClick={(e) => {
                      e.originalEvent.stopPropagation();
                      setSelectedOfficer(off);
                      setSelectedParking(null);
                    }}
                  >
                    <div className="relative cursor-pointer group">
                      <div className="p-1.5 bg-blue-600 border-2 border-white rounded-full shadow-lg">
                        <Shield className="w-4 h-4 text-white" />
                      </div>
                      <span className={`absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-slate-900 ${statusConfig.dot}`} />
                    </div>
                  </Marker>
                );
              })}

              {/* Parking Popup */}
              {selectedParking && (
                <Popup
                  longitude={selectedParking.location.coordinates[0]}
                  latitude={selectedParking.location.coordinates[1]}
                  anchor="bottom"
                  onClose={() => setSelectedParking(null)}
                  className="mapboxgl-popup-content-dark"
                >
                  <div className="p-3 bg-slate-900 text-white rounded-xl border border-slate-700 shadow-2xl min-w-[220px]">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2 mb-2">
                      <h4 className="font-bold text-sm truncate">{selectedParking.title}</h4>
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-bold ${
                          selectedParking.capacityPercent >= 85
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {selectedParking.capacityPercent}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 flex items-center gap-1 mb-2">
                      <MapPin className="w-3 h-3 text-slate-500" />
                      {selectedParking.address?.city || 'Dehradun'} • {selectedParking.parkingType || 'private'}
                    </p>
                    <div className="flex items-center justify-between text-xs py-1 px-2 bg-slate-800/80 rounded-lg mb-2">
                      <span className="text-slate-400">Available:</span>
                      <span className="font-semibold text-white">
                        {selectedParking.availableSpots} / {selectedParking.totalSpots}
                      </span>
                    </div>
                    <div className="text-center pt-1">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full block ${
                          selectedParking.statusText === 'FULL'
                            ? 'bg-rose-600/30 text-rose-400 border border-rose-500/30'
                            : selectedParking.statusText.includes('Likely')
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {selectedParking.statusText}
                      </span>
                    </div>
                  </div>
                </Popup>
              )}

              {/* Officer Popup */}
              {selectedOfficer && (
                <Popup
                  longitude={selectedOfficer.lastLocation.coordinates[0]}
                  latitude={selectedOfficer.lastLocation.coordinates[1]}
                  anchor="bottom"
                  onClose={() => setSelectedOfficer(null)}
                >
                  <div className="p-3 bg-slate-900 text-white rounded-xl border border-slate-700 shadow-2xl min-w-[180px]">
                    <div className="flex items-center gap-2 mb-2 border-b border-slate-800 pb-2">
                      <Shield className="w-4 h-4 text-blue-400" />
                      <h4 className="font-bold text-sm">{selectedOfficer.name}</h4>
                    </div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-400">Status:</span>
                      <span className={`font-semibold capitalize ${OFFICER_STATUS_COLORS[selectedOfficer.status]?.text}`}>
                        {selectedOfficer.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Last Seen:</span>
                      <span>{formatLastSeen(selectedOfficer.lastLocationAt)}</span>
                    </div>
                  </div>
                </Popup>
              )}
            </Map>
          </div>

          {/* Active Officers Roster Panel */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 shadow-xl backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-md font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-purple-400" />
                Active Patrol Unit Roster
              </h3>
              <span className="text-xs bg-slate-800 px-2.5 py-1 rounded-full text-slate-400 font-medium">
                {officers.length} Officers Registered
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[220px] overflow-y-auto pr-1">
              {officers.map((off) => {
                const statusConfig = OFFICER_STATUS_COLORS[off.status] || OFFICER_STATUS_COLORS.available;
                return (
                  <div
                    key={off._id}
                    className="p-3 bg-slate-800/50 border border-slate-700/60 rounded-xl flex items-center justify-between hover:bg-slate-800/80 transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                        <Shield className="w-4 h-4 text-blue-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-white leading-tight">{off.name}</p>
                        <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                          <Radio className="w-3 h-3 text-slate-500" />
                          {formatLastSeen(off.lastLocationAt)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-xs px-2.5 py-1 rounded-full border font-medium flex items-center gap-1.5 ${statusConfig.bg} ${statusConfig.text}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
                      {statusConfig.label}
                    </span>
                  </div>
                );
              })}
              {officers.length === 0 && (
                <div className="col-span-2 text-center py-6 text-slate-500 text-sm">
                  No police officers currently registered in telemetry.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Real-time Parking Telemetry Grid */}
        <div className="flex flex-col space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-md font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-blue-400" />
              Live Parking Telemetry
            </h3>

            {/* Filter Pills */}
            <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 text-xs">
              <button
                onClick={() => setFilterMode('all')}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  filterMode === 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setFilterMode('critical')}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  filterMode === 'critical' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Critical
              </button>
              <button
                onClick={() => setFilterMode('filling')}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  filterMode === 'filling' ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                Filling Fast
              </button>
            </div>
          </div>

          {/* Cards Scrollable Container */}
          <div className="space-y-4 max-h-[680px] overflow-y-auto pr-1">
            {filteredParkings.map((space) => {
              const isCritical = space.capacityPercent >= 85;
              const isWarning = space.capacityPercent >= 60 && space.capacityPercent < 85;

              return (
                <div
                  key={space._id}
                  onClick={() => {
                    const [lng, lat] = space.location?.coordinates || [0, 0];
                    if (lng && lat) {
                      setViewState((prev) => ({ ...prev, longitude: lng, latitude: lat, zoom: 15 }));
                      setSelectedParking(space);
                    }
                  }}
                  className={`p-4 bg-slate-900/80 border rounded-2xl transition-all cursor-pointer hover:scale-[1.01] shadow-lg backdrop-blur-sm ${
                    isCritical
                      ? 'border-rose-500/40 shadow-rose-950/20'
                      : isWarning
                      ? 'border-amber-500/30'
                      : 'border-slate-800'
                  }`}
                >
                  {/* Top Row: Title & Badge */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-white text-sm leading-snug">{space.title}</h4>
                        {space.pinkParking && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-pink-500/20 text-pink-400 border border-pink-500/30">
                            PINK
                          </span>
                        )}
                        <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                          {space.parkingType || 'private'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {space.address?.city || 'Dehradun'} • {space.availableSpots} spots free
                      </p>
                    </div>

                    {/* Radial Meter Percentage Badge */}
                    <div
                      className={`px-3 py-1.5 rounded-xl border text-sm font-black flex items-center justify-center ${
                        isCritical
                          ? 'bg-rose-500/20 text-rose-400 border-rose-500/40 animate-pulse'
                          : isWarning
                          ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                          : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      {space.capacityPercent}%
                    </div>
                  </div>

                  {/* Predicted Full Time Badge */}
                  <div className="mb-3">
                    <div
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                        space.statusText === 'FULL'
                          ? 'bg-rose-950/50 text-rose-300 border-rose-600/40'
                          : space.statusText.includes('Likely')
                          ? 'bg-amber-950/40 text-amber-300 border-amber-600/40'
                          : 'bg-emerald-950/30 text-emerald-300 border-emerald-600/30'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Prediction:</span>
                      </span>
                      <span className="font-bold">{space.statusText}</span>
                    </div>
                  </div>

                  {/* Slot Breakdown Progress Bars */}
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    {/* 2W */}
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-medium">2-Wheeler (2W)</span>
                      <span className="text-white font-semibold">
                        {space.vehicleBreakdown?.twoWheeler?.available || 0} /{' '}
                        {space.vehicleBreakdown?.twoWheeler?.total || 0} free
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 transition-all duration-500"
                        style={{
                          width: `${
                            (space.vehicleBreakdown?.twoWheeler?.total || 0) > 0
                              ? ((space.vehicleBreakdown?.twoWheeler?.occupied || 0) /
                                  (space.vehicleBreakdown?.twoWheeler?.total || 1)) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>

                    {/* 4W */}
                    <div className="flex items-center justify-between text-[11px] pt-1">
                      <span className="text-slate-400 font-medium">4-Wheeler (4W)</span>
                      <span className="text-white font-semibold">
                        {space.vehicleBreakdown?.fourWheeler?.available || 0} /{' '}
                        {space.vehicleBreakdown?.fourWheeler?.total || 0} free
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-purple-500 transition-all duration-500"
                        style={{
                          width: `${
                            (space.vehicleBreakdown?.fourWheeler?.total || 0) > 0
                              ? ((space.vehicleBreakdown?.fourWheeler?.occupied || 0) /
                                  (space.vehicleBreakdown?.fourWheeler?.total || 1)) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>

                    {/* HW */}
                    <div className="flex items-center justify-between text-[11px] pt-1">
                      <span className="text-slate-400 font-medium">Heavy Wheeler (HW)</span>
                      <span className="text-white font-semibold">
                        {space.vehicleBreakdown?.heavyWheeler?.available || 0} /{' '}
                        {space.vehicleBreakdown?.heavyWheeler?.total || 0} free
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 transition-all duration-500"
                        style={{
                          width: `${
                            (space.vehicleBreakdown?.heavyWheeler?.total || 0) > 0
                              ? ((space.vehicleBreakdown?.heavyWheeler?.occupied || 0) /
                                  (space.vehicleBreakdown?.heavyWheeler?.total || 1)) *
                                100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            {filteredParkings.length === 0 && (
              <div className="text-center py-10 bg-slate-900/40 border border-slate-800/80 rounded-2xl p-6">
                <AlertTriangle className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-300">No parkings match filter</p>
                <p className="text-xs text-slate-500 mt-1">Try switching filter pill above</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
