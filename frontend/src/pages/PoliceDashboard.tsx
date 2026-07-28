import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Map, { Marker, Popup } from 'react-map-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { toast } from 'react-toastify';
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
  Search,
  X,
  LocateFixed,
  Layers,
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
    pincode?: string;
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
  const [selectedVehicleType, setSelectedVehicleType] = useState<'all' | 'twoWheeler' | 'fourWheeler' | 'heavyWheeler'>('fourWheeler');
  const [displayMode, setDisplayMode] = useState<'available' | 'occupied'>('available');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pincodeQuery, setPincodeQuery] = useState<string>('');
  const [radiusKm, setRadiusKm] = useState<number>(1000); // 1000 = all distances
  const [myLocation, setMyLocation] = useState<{ latitude: number; longitude: number } | null>(null);

  // Floating panel toggle states
  const [showMetrics, setShowMetrics] = useState<boolean>(true);
  const [showTelemetry, setShowTelemetry] = useState<boolean>(true);
  const [showOfficers, setShowOfficers] = useState<boolean>(false);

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

  // Helper: Get vehicle-type specific metric
  const getVehicleTypeMetric = useCallback(
    (space: ParkingSpaceMetric, vt: 'all' | 'twoWheeler' | 'fourWheeler' | 'heavyWheeler') => {
      if (vt === 'all' || !space.vehicleBreakdown?.[vt]) {
        return {
          total: space.totalSpots || 1,
          available: space.availableSpots || 0,
          occupied: space.occupiedSpots || 0,
          capacityPercent: space.capacityPercent || 0,
          estimatedFullMinutes: space.estimatedFullMinutes,
          statusText: space.statusText || 'Not Filling',
        };
      }
      const b = space.vehicleBreakdown[vt]!;
      const total = b.total || 0;
      const available = b.available || 0;
      const occupied = b.occupied || 0;
      const capacityPercent =
        b.capacityPercent !== undefined
          ? b.capacityPercent
          : total > 0
          ? Math.min(100, Math.max(0, Math.round((occupied / total) * 100)))
          : 0;
      return {
        total,
        available,
        occupied,
        capacityPercent,
        estimatedFullMinutes: b.estimatedFullMinutes !== undefined ? b.estimatedFullMinutes : space.estimatedFullMinutes,
        statusText: b.statusText || space.statusText || 'Not Filling',
      };
    },
    []
  );

  // Helper: Get occupancy color thresholds (< 30% green, 30-69% amber/yellow, >= 70% red)
  const getOccupancyColor = useCallback((capacityPercent: number) => {
    if (capacityPercent >= 70) {
      return {
        bg: 'bg-rose-600',
        text: 'text-rose-400',
        border: 'border-rose-500/40',
        badgeBg: 'bg-rose-500/20',
        label: 'High / Full',
      };
    } else if (capacityPercent >= 30) {
      return {
        bg: 'bg-amber-600',
        text: 'text-amber-400',
        border: 'border-amber-500/40',
        badgeBg: 'bg-amber-500/20',
        label: 'Medium / Filling',
      };
    } else {
      return {
        bg: 'bg-emerald-600',
        text: 'text-emerald-400',
        border: 'border-emerald-500/30',
        badgeBg: 'bg-emerald-500/20',
        label: 'Normal / Available',
      };
    }
  }, []);

  // Helper: Format prediction time cleanly without negative numbers or tildes
  const formatPredictionTime = useCallback((mins: number | null | undefined) => {
    if (mins === null || mins === undefined || mins <= 0) return 'Not Filling';
    if (mins < 60) return `${mins} mins`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs} hrs`;
  }, []);

  // Geolocation & distance helper
  const calculateDistanceKm = useCallback((lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }, []);

  const fetchDashboardData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [parkRes, offRes] = await Promise.all([api.get('/police/dashboard'), api.get('/police/officers')]);
        if (parkRes.data?.success) {
          setParkings(parkRes.data.data || []);
        }
        if (offRes.data?.success) {
          setOfficers(offRes.data.data || []);
        }
      } catch (err: any) {
        console.error('Police Dashboard fetch error:', err);
        if (!silent) toast.error('Failed to update police traffic telemetry');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [setLoading]
  );

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(() => {
      fetchDashboardData(true);
    }, 15000); // 15-second telemetry polling
    return () => clearInterval(interval);
  }, [fetchDashboardData]);

  const handleMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        setMyLocation(coords);
        setViewState((prev) => ({
          ...prev,
          longitude: coords.longitude,
          latitude: coords.latitude,
          zoom: 14,
        }));
        toast.success('Centered on your GPS location');
      },
      () => {
        toast.error('Unable to retrieve your location');
      }
    );
  };

  const handleStatusChange = async (newStatus: 'available' | 'patrolling' | 'busy' | 'offline') => {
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
    return parkings.filter((space) => {
      const metric = getVehicleTypeMetric(space, selectedVehicleType);
      // 1. Status Filter Mode ('all' | 'critical' | 'filling')
      if (filterMode === 'critical' && metric.capacityPercent < 70) return false;
      if (
        filterMode === 'filling' &&
        (metric.estimatedFullMinutes === null || metric.estimatedFullMinutes === 0 || metric.estimatedFullMinutes > 60)
      ) {
        return false;
      }

      // 2. Search Query (Title, Street, City, State, Address, Pincode)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = space.title?.toLowerCase().includes(q);
        const streetMatch = space.address?.street?.toLowerCase().includes(q);
        const cityMatch = space.address?.city?.toLowerCase().includes(q);
        const stateMatch = space.address?.state?.toLowerCase().includes(q);
        const pincodeMatch = space.address?.pincode?.toLowerCase().includes(q);
        if (!titleMatch && !streetMatch && !cityMatch && !stateMatch && !pincodeMatch) {
          return false;
        }
      }

      // 3. Pincode Search
      if (pincodeQuery.trim()) {
        const p = pincodeQuery.toLowerCase().trim();
        const pinMatch = space.address?.pincode?.toLowerCase().includes(p);
        const cityMatch = space.address?.city?.toLowerCase().includes(p);
        const titleMatch = space.title?.toLowerCase().includes(p);
        const streetMatch = space.address?.street?.toLowerCase().includes(p);
        if (!pinMatch && !cityMatch && !titleMatch && !streetMatch) {
          return false;
        }
      }

      // 4. Radius Filter (from myLocation if set and radiusKm < 1000)
      if (myLocation && radiusKm && radiusKm < 1000) {
        const [lng, lat] = space.location?.coordinates || [0, 0];
        if (lat && lng) {
          const dist = calculateDistanceKm(myLocation.latitude, myLocation.longitude, lat, lng);
          if (dist > radiusKm) return false;
        }
      }

      return true;
    });
  }, [parkings, filterMode, searchQuery, pincodeQuery, myLocation, radiusKm, selectedVehicleType, calculateDistanceKm, getVehicleTypeMetric]);

  // Compute summary stats
  const summaryStats = useMemo(() => {
    const totalMonitored = parkings.length;
    const avgOccupancy =
      totalMonitored > 0
        ? Math.round(
            parkings.reduce((sum, p) => sum + getVehicleTypeMetric(p, selectedVehicleType).capacityPercent, 0) /
              totalMonitored
          )
        : 0;
    const criticalCount = parkings.filter((p) => getVehicleTypeMetric(p, selectedVehicleType).capacityPercent >= 70).length;
    const onlineOfficers = officers.filter((o) => o.status !== 'offline').length;

    return {
      totalMonitored,
      avgOccupancy,
      criticalCount,
      onlineOfficers,
    };
  }, [parkings, officers, selectedVehicleType, getVehicleTypeMetric]);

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

      {/* Full-Screen Immersive Map Viewport */}
      <div className="relative w-full h-[calc(100vh-73px)] bg-slate-950 overflow-hidden">
        {/* Top Floating Command Bar (Search + Radius + My Location + Toggle Buttons) */}
        <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
          {/* Left: Searching & Location Controls */}
          <div className="flex items-center gap-2 flex-wrap bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-2xl p-2 shadow-2xl pointer-events-auto relative">
            {/* Title / City Search Input with Autocomplete Suggestions */}
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3" />
              <input
                type="text"
                placeholder="Search parking name, city, address..."
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 200)}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-7 py-1.5 bg-slate-800/80 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 w-52 sm:w-64 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchQuery('');
                  }}
                  className="absolute right-2 text-slate-400 hover:text-white p-0.5 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Autocomplete Suggestions Dropdown */}
              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute top-full left-0 mt-2 w-72 max-h-72 bg-slate-900/95 backdrop-blur-xl border border-slate-700/90 rounded-2xl shadow-2xl overflow-y-auto z-50 p-2 space-y-1">
                  {filteredParkings.slice(0, 6).map((sp) => {
                    const metric = getVehicleTypeMetric(sp, selectedVehicleType);
                    const color = getOccupancyColor(metric.capacityPercent);
                    return (
                      <button
                        key={sp._id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSearchQuery(sp.title);
                          setSearchFocused(false);
                          const [lng, lat] = sp.location?.coordinates || [0, 0];
                          if (lng && lat) {
                            setViewState((prev) => ({ ...prev, longitude: lng, latitude: lat, zoom: 16 }));
                            setSelectedParking(sp);
                          }
                        }}
                        className="w-full text-left p-2.5 rounded-xl hover:bg-slate-800/80 transition-colors flex items-center justify-between group"
                      >
                        <div>
                          <p className="text-xs font-bold text-white group-hover:text-blue-400">{sp.title}</p>
                          <p className="text-[10px] text-slate-400">
                            {sp.address?.city || 'Dehradun'} • {metric.available} spots free
                          </p>
                        </div>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${color.badgeBg} ${color.text}`}>
                          {displayMode === 'occupied' ? `🔴 ${metric.occupied}/${metric.total}` : `🚗 ${metric.available}/${metric.total}`}
                        </span>
                      </button>
                    );
                  })}
                  {filteredParkings.length === 0 && (
                    <div className="p-3 text-center text-xs text-slate-400">
                      No matching parking spots or cities found
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Pincode & Radius Search */}
            <div className="relative flex items-center">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3" />
              <input
                type="text"
                placeholder="Pincode / area..."
                value={pincodeQuery}
                onChange={(e) => setPincodeQuery(e.target.value)}
                className="pl-9 pr-7 py-1.5 bg-slate-800/80 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 w-36 sm:w-44 transition-all"
              />
              {pincodeQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPincodeQuery('');
                  }}
                  className="absolute right-2 text-slate-400 hover:text-white p-0.5 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Radius Selector */}
            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="bg-slate-800/80 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-medium"
            >
              <option value={1000}>All Distances</option>
              <option value={5}>Within 5 km</option>
              <option value={10}>Within 10 km</option>
              <option value={25}>Within 25 km</option>
              <option value={50}>Within 50 km</option>
            </select>

            {/* Vehicle Type Selector (All, 2W, 4W, HW) */}
            <select
              value={selectedVehicleType}
              onChange={(e) => setSelectedVehicleType(e.target.value as any)}
              className="bg-slate-800/80 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-blue-500 font-medium"
              title="Filter meter and prediction by vehicle type"
            >
              <option value="all">🚗 All Vehicles</option>
              <option value="twoWheeler">🛵 2-Wheeler (2W)</option>
              <option value="fourWheeler">🚙 4-Wheeler (4W)</option>
              <option value="heavyWheeler">🚚 Heavy Wheeler (HW)</option>
            </select>

            {/* Available / Occupied Toggle */}
            <div className="flex bg-slate-800/80 rounded-xl p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => setDisplayMode('available')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${displayMode === 'available' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'}`}
              >
                ✅ Available
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('occupied')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${displayMode === 'occupied' ? 'bg-rose-600 text-white' : 'text-slate-300 hover:text-white'}`}
              >
                🔴 Occupied
              </button>
            </div>

            {/* My Location Pin Reset Button */}
            <button
              onClick={handleMyLocation}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/90 hover:bg-blue-600 text-white rounded-xl text-xs font-semibold shadow-md transition-all border border-blue-400/30"
              title="Center map to your GPS location"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>📍 My Location</span>
            </button>

            {(searchQuery || pincodeQuery || radiusKm !== 1000 || myLocation || selectedVehicleType !== 'fourWheeler') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setPincodeQuery('');
                  setRadiusKm(1000);
                  setMyLocation(null);
                  setSelectedVehicleType('fourWheeler');
                }}
                className="px-2 py-1 bg-slate-800 hover:bg-rose-900/50 text-slate-300 hover:text-rose-300 rounded-lg text-xs font-medium transition-colors"
                title="Reset all search filters"
              >
                Reset
              </button>
            )}
          </div>

          {/* Right: Floating Overlay Panel Toggle Buttons & Map Style */}
          <div className="flex items-center gap-2 flex-wrap bg-slate-900/90 backdrop-blur-md border border-slate-700/80 rounded-2xl p-2 shadow-2xl pointer-events-auto">
            {/* Toggle Summary Metrics Card Ribbon */}
            <button
              onClick={() => setShowMetrics(!showMetrics)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shadow-sm border ${
                showMetrics
                  ? 'bg-blue-600 text-white border-blue-400/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <Car className="w-3.5 h-3.5" />
              <span>📊 Metrics</span>
            </button>

            {/* Toggle Live Telemetry Panel */}
            <button
              type="button"
              onClick={() => setShowTelemetry(!showTelemetry)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shadow-sm border ${
                showTelemetry
                  ? 'bg-blue-600 text-white border-blue-400/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>📋 Live Telemetry ({filteredParkings.length})</span>
            </button>

            {/* Toggle Active Patrols Panel */}
            <button
              type="button"
              onClick={() => setShowOfficers(!showOfficers)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shadow-sm border ${
                showOfficers
                  ? 'bg-purple-600 text-white border-purple-400/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>👮 Patrols ({summaryStats.onlineOfficers})</span>
            </button>

            {/* Divider */}
            <div className="h-5 w-[1px] bg-slate-700 mx-0.5" />

            {/* Map Style Switcher */}
            <div className="flex bg-slate-800/80 rounded-xl p-0.5 border border-slate-700">
              <button
                type="button"
                onClick={() => setMapStyle('mapbox://styles/mapbox/streets-v11')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/streets-v11'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🗺️ Streets
              </button>
              <button
                type="button"
                onClick={() => setMapStyle('mapbox://styles/mapbox/dark-v11')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/dark-v11'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🌙 Dark
              </button>
              <button
                type="button"
                onClick={() => setMapStyle('mapbox://styles/mapbox/satellite-streets-v12')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/satellite-streets-v12'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                🛰️ Satellite
              </button>
            </div>
          </div>
        </div>

        {/* Floating Overlay: Summary Metrics Cards Ribbon */}
        {showMetrics && (
          <div className="absolute top-20 left-4 right-4 z-10 transition-all duration-300 pointer-events-none">
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pointer-events-auto">
              <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xl backdrop-blur-md">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Parkings</p>
                  <p className="text-3xl font-bold text-white mt-1">{summaryStats.totalMonitored}</p>
                </div>
                <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                  <Car className="w-6 h-6 text-blue-400" />
                </div>
              </div>

              <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xl backdrop-blur-md">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Avg Occupancy</p>
                  <p className="text-3xl font-bold text-white mt-1">{summaryStats.avgOccupancy}%</p>
                </div>
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                  <Activity className="w-6 h-6 text-emerald-400" />
                </div>
              </div>

              <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xl backdrop-blur-md">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Near Full (&gt;70%)</p>
                  <p className="text-3xl font-bold text-rose-400 mt-1">{summaryStats.criticalCount}</p>
                </div>
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl">
                  <AlertTriangle className="w-6 h-6 text-rose-400 animate-pulse" />
                </div>
              </div>

              <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 flex items-center justify-between shadow-xl backdrop-blur-md">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Officers Online</p>
                  <p className="text-3xl font-bold text-white mt-1">{summaryStats.onlineOfficers}</p>
                </div>
                <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl">
                  <Users className="w-6 h-6 text-purple-400" />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Floating Overlay: Live Parking Telemetry Sidebar Panel */}
        {showTelemetry && (
          <div className="absolute top-20 right-4 bottom-4 w-96 z-10 transition-all duration-300 bg-slate-900/95 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-blue-400" />
                <h3 className="text-md font-bold text-white">Live Parking Telemetry</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTelemetry(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
                title="Close telemetry panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Pills and Vehicle Type Pills */}
            <div className="px-4 py-2 border-b border-slate-800/80 bg-slate-900/30 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Status:</span>
                <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`px-2 py-0.5 rounded-lg font-medium transition-colors ${
                      filterMode === 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('critical')}
                    className={`px-2 py-0.5 rounded-lg font-medium transition-colors ${
                      filterMode === 'critical' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Critical
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('filling')}
                    className={`px-2 py-0.5 rounded-lg font-medium transition-colors ${
                      filterMode === 'filling' ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Filling
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Vehicle Type:</span>
                <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleType('all')}
                    className={`px-2 py-0.5 rounded-lg font-medium transition-colors ${
                      selectedVehicleType === 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleType('twoWheeler')}
                    className={`px-2 py-0.5 rounded-lg font-medium transition-colors ${
                      selectedVehicleType === 'twoWheeler' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    2W
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleType('fourWheeler')}
                    className={`px-2 py-0.5 rounded-lg font-medium transition-colors ${
                      selectedVehicleType === 'fourWheeler' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    4W
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleType('heavyWheeler')}
                    className={`px-2 py-0.5 rounded-lg font-medium transition-colors ${
                      selectedVehicleType === 'heavyWheeler' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    HW
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable Telemetry Card List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {filteredParkings.map((space) => {
                const metric = getVehicleTypeMetric(space, selectedVehicleType);
                const color = getOccupancyColor(metric.capacityPercent);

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
                    className={`p-4 bg-slate-900/80 border rounded-2xl transition-all cursor-pointer hover:scale-[1.01] shadow-lg backdrop-blur-sm ${color.border}`}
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
                          {space.address?.city || 'Dehradun'} • {displayMode === 'occupied' ? `${metric.occupied} / ${metric.total} occupied` : `${metric.available} / ${metric.total} spots free`}
                        </p>
                      </div>

                      {/* Available Slots Badge */}
                      <div
                        className={`px-3 py-1.5 rounded-xl border text-sm font-black flex items-center justify-center ${color.badgeBg} ${color.text} ${color.border}`}
                      >
                        {displayMode === 'occupied' ? `🔴 ${metric.occupied}/${metric.total}` : `🚗 ${metric.available}/${metric.total}`}
                      </div>
                    </div>

                    {/* Prediction Badge */}
                    <div className="mb-3">
                      {metric.available <= 0 ? (
                        <div className="px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between bg-rose-950/40 text-rose-300 border-rose-600/30">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Prediction:</span>
                          </span>
                          <span className="font-extrabold text-rose-400">FULL (No Free Spots)</span>
                        </div>
                      ) : metric.estimatedFullMinutes !== null && metric.estimatedFullMinutes > 0 ? (
                        <div className="px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between bg-amber-950/40 text-amber-300 border-amber-600/30">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 animate-spin-slow" />
                            <span>Likely to Full in:</span>
                          </span>
                          <span className="font-extrabold text-amber-400">
                            {formatPredictionTime(metric.estimatedFullMinutes)}
                          </span>
                        </div>
                      ) : (
                        <div className="px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between bg-emerald-950/30 text-emerald-300 border-emerald-600/30">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Prediction:</span>
                          </span>
                          <span className="font-bold">Not Filling</span>
                        </div>
                      )}
                    </div>

                    {/* Vehicle Breakdown Mini Progress Bars */}
                    <div className="space-y-2 pt-2 border-t border-slate-800/80">
                      {/* 2-Wheeler */}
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

                      {/* 4-Wheeler */}
                      <div className="flex items-center justify-between text-[11px] pt-1">
                        <span className="text-slate-400 font-medium">4-Wheeler (4W)</span>
                        <span className="text-white font-semibold">
                          {space.vehicleBreakdown?.fourWheeler?.available || 0} /{' '}
                          {space.vehicleBreakdown?.fourWheeler?.total || 0} free
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-500"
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

                      {/* Heavy Wheeler */}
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
                  <p className="text-xs text-slate-500 mt-1">Try switching filter pill or clearing search</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Floating Overlay: Active Patrol Roster Panel */}
        {showOfficers && (
          <div className="absolute bottom-4 left-4 w-80 max-h-[380px] z-10 transition-all duration-300 bg-slate-900/95 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-purple-400" />
                <h3 className="text-md font-bold text-white">Active Patrol Roster</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowOfficers(false)}
                className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
                title="Close patrol roster"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {officers.map((off) => {
                const statusConfig = OFFICER_STATUS_COLORS[off.status] || OFFICER_STATUS_COLORS.available;
                return (
                  <div
                    key={off._id}
                    onClick={() => {
                      const coords = off.lastLocation?.coordinates;
                      if (coords && coords[0] !== 0 && coords[1] !== 0) {
                        setViewState((prev) => ({ ...prev, longitude: coords[0], latitude: coords[1], zoom: 15 }));
                        setSelectedOfficer(off);
                      }
                    }}
                    className="p-3 bg-slate-800/50 border border-slate-700/60 rounded-xl flex items-center justify-between hover:bg-slate-800/90 transition-colors cursor-pointer"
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
                <div className="text-center py-6 text-slate-500 text-sm">
                  No police officers currently registered in telemetry.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Full-Screen Map Component */}
        <Map
          {...viewState}
          onMove={(evt) => setViewState(evt.viewState)}
          style={{ width: '100%', height: '100%' }}
          mapStyle={mapStyle}
          mapboxAccessToken={env.MAPBOX_TOKEN || 'pk.eyJ1IjoicGFya2Vhc2UxIiwiYSI6ImNtNGN1M3pmZzBkdWoya3M4OGFydjgzMzUifQ.wbsW51a7zFMq0yz0SeV6_A'}
        >
          {/* Parking Markers */}
          {filteredParkings.map((space) => {
            const [lng, lat] = space.location?.coordinates || [0, 0];
            if (!lng || !lat) return null;

            const metric = getVehicleTypeMetric(space, selectedVehicleType);
            const color = getOccupancyColor(metric.capacityPercent);
            const isCritical = metric.capacityPercent >= 70;
            const markerColor =
              metric.capacityPercent >= 70
                ? 'bg-rose-600 border-rose-300'
                : metric.capacityPercent >= 30
                ? 'bg-amber-600 border-amber-300'
                : 'bg-emerald-600 border-emerald-300';

            return (
              <Marker
                key={space._id}
                longitude={lng}
                latitude={lat}
                anchor="bottom"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  setSelectedParking(space);
                }}
              >
                <div className="relative group cursor-pointer">
                  {isCritical && (
                    <span className="animate-ping absolute -top-1 -right-1 inline-flex h-3 w-3 rounded-full bg-rose-400 opacity-75" />
                  )}

                  <div
                    className={`px-2.5 py-1 rounded-full border-2 text-white font-extrabold text-xs shadow-2xl flex items-center gap-1 transition-transform hover:scale-110 ${markerColor}`}
                  >
                    <span>{displayMode === 'occupied' ? `🔴 ${metric.occupied}/${metric.total}` : `🚗 ${metric.available}/${metric.total}`}</span>
                  </div>
                </div>
              </Marker>
            );
          })}

          {/* Officer Markers */}
          {officers.map((off) => {
            const coords = off.lastLocation?.coordinates;
            if (!coords || coords[0] === 0 || coords[1] === 0) return null;

            const statusConfig = OFFICER_STATUS_COLORS[off.status] || OFFICER_STATUS_COLORS.available;

            return (
              <Marker
                key={off._id}
                longitude={coords[0]}
                latitude={coords[1]}
                anchor="bottom"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  setSelectedOfficer(off);
                }}
              >
                <div
                  className={`p-1.5 rounded-full border-2 border-white shadow-xl flex items-center justify-center cursor-pointer transition-transform hover:scale-125 ${statusConfig.bg}`}
                >
                  <Shield className={`w-4 h-4 ${statusConfig.text}`} />
                </div>
              </Marker>
            );
          })}

          {/* My Current Location GPS Marker */}
          {myLocation && (
            <Marker longitude={myLocation.longitude} latitude={myLocation.latitude} anchor="center">
              <div className="relative flex items-center justify-center">
                <span className="animate-ping absolute inline-flex h-10 w-10 rounded-full bg-blue-400 opacity-75" />
                <div className="relative bg-blue-600 border-2 border-white rounded-full p-2.5 shadow-xl">
                  <LocateFixed className="w-5 h-5 text-white" />
                </div>
              </div>
            </Marker>
          )}

          {/* Parking Popup */}
          {selectedParking && (
            <Popup
              longitude={selectedParking.location.coordinates[0]}
              latitude={selectedParking.location.coordinates[1]}
              anchor="top"
              onClose={() => setSelectedParking(null)}
              closeOnClick={false}
            >
              <div className="p-3 bg-slate-900 text-white rounded-xl border border-slate-700 shadow-2xl min-w-[220px]">
                <div className="flex items-center justify-between mb-2 border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm">{selectedParking.title}</h4>
                    <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-bold">
                      {selectedParking.parkingType || 'private'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedParking(null)}
                    className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
                    title="Close parking popup"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {(() => {
                  const popupMetric = getVehicleTypeMetric(selectedParking, selectedVehicleType);
                  const popupColor = getOccupancyColor(popupMetric.capacityPercent);
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Status:</span>
                        <span className={`font-bold ${popupColor.text}`}>
                          {popupMetric.capacityPercent}% Occupied
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-slate-400">{displayMode === 'occupied' ? 'Occupied:' : 'Available:'}</span>
                        <span className="font-semibold text-white">
                          {displayMode === 'occupied' ? `🔴 ${popupMetric.occupied} / ${popupMetric.total} spots` : `🚗 ${popupMetric.available} / ${popupMetric.total} spots`}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-slate-400">Full Time Est:</span>
                        <span className="font-semibold text-amber-300">
                          {popupMetric.estimatedFullMinutes && popupMetric.estimatedFullMinutes > 0
                            ? formatPredictionTime(popupMetric.estimatedFullMinutes)
                            : popupMetric.available <= 0
                            ? 'FULL'
                            : 'Not filling'}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-slate-400">Filter:</span>
                        <span className="font-medium text-slate-300">
                          {selectedVehicleType === 'all' ? 'All Vehicles'
                            : selectedVehicleType === 'twoWheeler' ? '2-Wheeler'
                            : selectedVehicleType === 'fourWheeler' ? '4-Wheeler'
                            : 'Heavy Wheeler'}
                        </span>
                      </div>
                    </div>
                  );
                })()}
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
                <div className="flex items-center justify-between mb-2 border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-blue-400" />
                    <h4 className="font-bold text-sm">{selectedOfficer.name}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOfficer(null)}
                    className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
                    title="Close officer popup"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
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
    </div>
  );
}
