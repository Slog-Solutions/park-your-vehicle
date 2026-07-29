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
  RefreshCw,
  Activity,
  Radio,
  ChevronDown,
  TrendingUp,
  Search,
  X,
  LocateFixed,
} from 'lucide-react';
import {
  MdDirectionsCar,
  MdBarChart,
  MdAssignment,
  MdLocalPolice,
  MdMap,
  MdDarkMode,
  MdSatelliteAlt,
  MdCheckCircle,
  MdCancel,
} from 'react-icons/md';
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

const VEHICLE_TYPES = ['twoWheeler', 'fourWheeler', 'heavyWheeler'] as const;
const VEHICLE_TYPE_LABELS: Record<(typeof VEHICLE_TYPES)[number], string> = {
  twoWheeler: '2-Wheeler (2W)',
  fourWheeler: '4-Wheeler (4W)',
  heavyWheeler: 'Heavy Wheeler (HW)',
};

// Officer status is its own 4-state system, distinct from parking availability
// (which uses the app's signal-* tokens) — deliberately kept on plain
// emerald/amber/brand/ink rather than reusing signal-*, so the two concepts
// never look interchangeable. "busy" reuses the brand red on purpose: it's
// the same value as signal.full, so red consistently means "needs attention"
// everywhere on this page, whether that's a full parking or a busy officer.
const OFFICER_STATUS_COLORS: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  available: {
    bg: 'bg-emerald-50 border-emerald-200',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
    label: 'Available',
  },
  patrolling: {
    bg: 'bg-amber-50 border-amber-200',
    text: 'text-amber-700',
    dot: 'bg-amber-500',
    label: 'Patrolling',
  },
  busy: {
    bg: 'bg-brand-50 border-brand-200',
    text: 'text-brand-700',
    dot: 'bg-brand-500',
    label: 'Busy',
  },
  offline: {
    bg: 'bg-ink/5 border-line',
    text: 'text-ink-400',
    dot: 'bg-ink-400',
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
        (b as any).capacityPercent !== undefined
          ? (b as any).capacityPercent
          : total > 0
          ? Math.min(100, Math.max(0, Math.round((occupied / total) * 100)))
          : 0;
      return {
        total,
        available,
        occupied,
        capacityPercent,
        estimatedFullMinutes: (b as any).estimatedFullMinutes !== undefined ? (b as any).estimatedFullMinutes : space.estimatedFullMinutes,
        statusText: (b as any).statusText || space.statusText || 'Not Filling',
      };
    },
    []
  );

  // Helper: Get occupancy status colors — the ONLY place green/amber/red are
  // used to mean availability on this page. Maps directly onto the app's
  // signal-* tokens (signal.full === brand-500, so "critical" and "brand" are
  // literally the same red, not two competing accents).
  const getOccupancyColor = useCallback((capacityPercent: number) => {
    if (capacityPercent >= 70) {
      return {
        bg: 'bg-signal-full',
        text: 'text-signal-full',
        border: 'border-signal-full/40',
        badgeBg: 'bg-signal-full/10',
        label: 'High / Full',
      };
    } else if (capacityPercent >= 30) {
      return {
        bg: 'bg-signal-limited',
        text: 'text-signal-limited',
        border: 'border-signal-limited/40',
        badgeBg: 'bg-signal-limited/10',
        label: 'Medium / Filling',
      };
    } else {
      return {
        bg: 'bg-signal-available',
        text: 'text-signal-available',
        border: 'border-signal-available/40',
        badgeBg: 'bg-signal-available/10',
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
      else setRefreshing(true);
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
        else setRefreshing(false);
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

  // Compute summary stats — driven by filteredParkings, NOT the raw list, so
  // the metric bar actually reflects whatever search/filters are active
  // instead of always showing the unfiltered totals.
  const summaryStats = useMemo(() => {
    const totalMonitored = parkings.length;
    const visibleCount = filteredParkings.length;
    const avgOccupancy =
      visibleCount > 0
        ? Math.round(
            filteredParkings.reduce((sum, p) => sum + getVehicleTypeMetric(p, selectedVehicleType).capacityPercent, 0) /
              visibleCount
          )
        : 0;
    const criticalCount = filteredParkings.filter((p) => getVehicleTypeMetric(p, selectedVehicleType).capacityPercent >= 70).length;
    const onlineOfficers = officers.filter((o) => o.status !== 'offline').length;

    return {
      totalMonitored,
      visibleCount,
      avgOccupancy,
      criticalCount,
      onlineOfficers,
    };
  }, [parkings, filteredParkings, officers, selectedVehicleType, getVehicleTypeMetric]);

  const isFiltered = summaryStats.visibleCount !== summaryStats.totalMonitored;

  const formatLastSeen = (timestamp: string | null) => {
    if (!timestamp) return 'Never';
    const diffSeconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
    if (diffSeconds < 60) return 'Just now';
    const minutes = Math.floor(diffSeconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  };

  // Height match: the Navbar every route renders under is h-16 (4rem). Using
  // that instead of a scrolling min-h-screen + a hardcoded header-height
  // subtraction is what fixes the black strip below the map — see the plan
  // for the full root-cause writeup.
  if (loading) {
    return (
      <div className="h-[calc(100vh-4rem)] bg-paper flex flex-col items-center justify-center text-ink">
        <div className="w-12 h-12 border-4 border-brand-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-ink-400 font-medium">Initializing Traffic Command Center...</p>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-4rem)] overflow-hidden bg-paper text-ink flex flex-col font-sans">
      {/* Full-Screen Immersive Map Viewport */}
      <div className="relative w-full h-full bg-paper overflow-hidden">
        {/* Top Floating Command Bar (Search + Radius + My Location + Toggle Buttons) */}
        <div className="absolute top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
          {/* Left: Searching & Location Controls */}
          <div className="flex items-center gap-2 flex-wrap bg-white/95 backdrop-blur-md border border-line rounded-2xl p-2 shadow-panel pointer-events-auto relative">
            {/* Title / City Search Input with Autocomplete Suggestions */}
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-ink-400 absolute left-3" />
              <input
                type="text"
                placeholder="Search parking name, city, address..."
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 200)}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-7 py-1.5 bg-paper border border-line rounded-xl text-xs text-ink placeholder-ink-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 w-52 sm:w-64 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchQuery('');
                  }}
                  className="absolute right-2 text-ink-400 hover:text-ink p-0.5 rounded"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Autocomplete Suggestions Dropdown */}
              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute top-full left-0 mt-2 w-72 max-h-72 bg-white/98 backdrop-blur-xl border border-line rounded-2xl shadow-panel overflow-y-auto z-50 p-2 space-y-1">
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
                        className="w-full text-left p-2.5 rounded-xl hover:bg-paper transition-colors flex items-center justify-between group"
                      >
                        <div>
                          <p className="text-xs font-semibold text-ink group-hover:text-brand-600">{sp.title}</p>
                          <p className="text-[10px] text-ink-400">
                            {sp.address?.city || 'Dehradun'} • {metric.available} spots free
                          </p>
                        </div>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-lg tabular-nums flex items-center gap-1 ${color.badgeBg} ${color.text}`}>
                          {displayMode === 'occupied' ? <MdCancel className="w-3 h-3" /> : <MdDirectionsCar className="w-3 h-3" />}
                          {displayMode === 'occupied' ? `${metric.occupied}/${metric.total}` : `${metric.available}/${metric.total}`}
                        </span>
                      </button>
                    );
                  })}
                  {filteredParkings.length === 0 && (
                    <div className="p-3 text-center text-xs text-ink-400">No matching parking spots or cities found</div>
                  )}
                </div>
              )}
            </div>

            {/* Pincode & Radius Search */}
            <div className="relative flex items-center">
              <MapPin className="w-4 h-4 text-ink-400 absolute left-3" />
              <input
                type="text"
                placeholder="Pincode / area..."
                value={pincodeQuery}
                onChange={(e) => setPincodeQuery(e.target.value)}
                className="pl-9 pr-7 py-1.5 bg-paper border border-line rounded-xl text-xs text-ink placeholder-ink-400 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 w-36 sm:w-44 transition-all"
              />
              {pincodeQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPincodeQuery('');
                  }}
                  className="absolute right-2 text-ink-400 hover:text-ink p-0.5 rounded"
                  aria-label="Clear pincode search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Radius Selector */}
            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="bg-paper border border-line rounded-xl px-2.5 py-1.5 text-xs text-ink-600 focus:outline-none focus:border-brand-500 font-medium"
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
              className="bg-paper border border-line rounded-xl px-2.5 py-1.5 text-xs text-ink-600 focus:outline-none focus:border-brand-500 font-medium"
              title="Filter meter and prediction by vehicle type"
            >
              <option value="all">All Vehicles</option>
              <option value="twoWheeler">2-Wheeler (2W)</option>
              <option value="fourWheeler">4-Wheeler (4W)</option>
              <option value="heavyWheeler">Heavy Wheeler (HW)</option>
            </select>

            {/* Available / Occupied Toggle */}
            <div className="flex bg-paper rounded-xl p-0.5 border border-line">
              <button
                type="button"
                onClick={() => setDisplayMode('available')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                  displayMode === 'available' ? 'bg-signal-available text-white' : 'text-ink-600 hover:text-ink'
                }`}
              >
                <MdCheckCircle className="w-3.5 h-3.5" />
                Available
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('occupied')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                  displayMode === 'occupied' ? 'bg-signal-full text-white' : 'text-ink-600 hover:text-ink'
                }`}
              >
                <MdCancel className="w-3.5 h-3.5" />
                Occupied
              </button>
            </div>

            {/* My Location Pin Reset Button */}
            <button
              onClick={handleMyLocation}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
              title="Center map to your GPS location"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>My Location</span>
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
                className="px-2.5 py-1.5 bg-paper hover:bg-signal-full/10 text-ink-600 hover:text-signal-full border border-line rounded-lg text-xs font-medium transition-colors"
                title="Reset all search filters"
              >
                Reset
              </button>
            )}
          </div>

          {/* Right: Floating Overlay Panel Toggle Buttons, Map Style, Officer Status, Refresh */}
          <div className="flex items-center gap-2 flex-wrap bg-white/95 backdrop-blur-md border border-line rounded-2xl p-2 shadow-panel pointer-events-auto">
            {/* Toggle Summary Metrics Bar */}
            <button
              onClick={() => setShowMetrics(!showMetrics)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                showMetrics ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-ink-600 border-line hover:text-ink'
              }`}
            >
              <MdBarChart className="w-3.5 h-3.5" />
              <span>Metrics</span>
            </button>

            {/* Toggle Live Telemetry Panel */}
            <button
              type="button"
              onClick={() => setShowTelemetry(!showTelemetry)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                showTelemetry ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-ink-600 border-line hover:text-ink'
              }`}
            >
              <MdAssignment className="w-3.5 h-3.5" />
              <span className="tabular-nums">Live Telemetry ({filteredParkings.length})</span>
            </button>

            {/* Toggle Active Patrols Panel */}
            <button
              type="button"
              onClick={() => setShowOfficers(!showOfficers)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                showOfficers ? 'bg-ink text-white border-ink' : 'bg-white text-ink-600 border-line hover:text-ink'
              }`}
            >
              <MdLocalPolice className="w-3.5 h-3.5" />
              <span className="tabular-nums">Patrols ({summaryStats.onlineOfficers})</span>
            </button>

            {/* Divider */}
            <div className="h-5 w-[1px] bg-line mx-0.5" />

            {/* Map Style Switcher */}
            <div className="flex bg-paper rounded-xl p-0.5 border border-line">
              <button
                type="button"
                onClick={() => setMapStyle('mapbox://styles/mapbox/streets-v11')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/streets-v11' ? 'bg-brand-500 text-white' : 'text-ink-600 hover:text-ink'
                }`}
              >
                <MdMap className="w-3.5 h-3.5" />
                Streets
              </button>
              <button
                type="button"
                onClick={() => setMapStyle('mapbox://styles/mapbox/dark-v11')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/dark-v11' ? 'bg-brand-500 text-white' : 'text-ink-600 hover:text-ink'
                }`}
              >
                <MdDarkMode className="w-3.5 h-3.5" />
                Dark
              </button>
              <button
                type="button"
                onClick={() => setMapStyle('mapbox://styles/mapbox/satellite-streets-v12')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors ${
                  mapStyle === 'mapbox://styles/mapbox/satellite-streets-v12' ? 'bg-brand-500 text-white' : 'text-ink-600 hover:text-ink'
                }`}
              >
                <MdSatelliteAlt className="w-3.5 h-3.5" />
                Satellite
              </button>
            </div>

            {/* Divider */}
            <div className="h-5 w-[1px] bg-line mx-0.5" />

            {/* Live Clock */}
            <div className="hidden md:flex items-center gap-1.5 px-2 text-xs font-semibold text-ink-600 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-ink-400" />
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>

            {/* Officer Status Selector (relocated from the old top header) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  OFFICER_STATUS_COLORS[myStatus]?.bg || OFFICER_STATUS_COLORS.available.bg
                } ${OFFICER_STATUS_COLORS[myStatus]?.text || OFFICER_STATUS_COLORS.available.text}`}
              >
                <span className={`w-2 h-2 rounded-full animate-pulse ${OFFICER_STATUS_COLORS[myStatus]?.dot || 'bg-emerald-500'}`} />
                <span>{OFFICER_STATUS_COLORS[myStatus]?.label || 'Available'}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </button>

              {statusDropdownOpen && (
                <div className="absolute right-0 mt-2 w-40 bg-white border border-line rounded-xl shadow-panel py-1.5 z-50">
                  {Object.entries(OFFICER_STATUS_COLORS).map(([key, config]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        handleStatusChange(key as any);
                        setStatusDropdownOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs flex items-center gap-2 hover:bg-paper transition-colors"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
                      <span className={config.text}>{config.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Refresh Button (relocated from the old top header) */}
            <button
              onClick={() => fetchDashboardData(true)}
              disabled={refreshing}
              className="p-2 bg-white hover:bg-paper border border-line rounded-xl text-ink-600 hover:text-ink transition-all disabled:opacity-50"
              title="Refresh telemetry"
              aria-label="Refresh telemetry"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Floating Overlay: Summary Metrics Bar */}
        {showMetrics && (
          <div className="absolute top-30 left-4 right-4 z-10 pointer-events-none">
            <section className="flex flex-wrap items-stretch gap-x-5 gap-y-3 bg-white/95 backdrop-blur-md border border-line rounded-2xl shadow-panel px-5 py-3.5 pointer-events-auto">
              <div className="flex items-center gap-2.5 pr-5 border-r border-line last:border-r-0 last:pr-0">
                <div className="p-2 bg-paper rounded-xl">
                  <Car className="w-5 h-5 text-ink-600" />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">Parkings</p>
                  <p className="text-2xl font-display font-extrabold text-ink tabular-nums leading-none mt-0.5">
                    {summaryStats.visibleCount}
                    {isFiltered && <span className="text-xs font-sans font-medium text-ink-400"> / {summaryStats.totalMonitored}</span>}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pr-5 border-r border-line last:border-r-0 last:pr-0">
                <div className="p-2 bg-paper rounded-xl">
                  <Activity className="w-5 h-5 text-ink-600" />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">Avg Occupancy</p>
                  <p className="text-2xl font-display font-extrabold text-ink tabular-nums leading-none mt-0.5">{summaryStats.avgOccupancy}%</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pr-5 border-r border-line last:border-r-0 last:pr-0">
                <div className={`p-2 rounded-xl ${summaryStats.criticalCount > 0 ? 'bg-signal-full/10' : 'bg-paper'}`}>
                  <AlertTriangle className={`w-5 h-5 ${summaryStats.criticalCount > 0 ? 'text-signal-full' : 'text-ink-600'}`} />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">Near Full (&gt;70%)</p>
                  <p
                    className={`text-2xl font-display font-extrabold tabular-nums leading-none mt-0.5 ${
                      summaryStats.criticalCount > 0 ? 'text-signal-full' : 'text-ink'
                    }`}
                  >
                    {summaryStats.criticalCount}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-paper rounded-xl">
                  <Users className="w-5 h-5 text-ink-600" />
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">Officers Online</p>
                  <p className="text-2xl font-display font-extrabold text-ink tabular-nums leading-none mt-0.5">{summaryStats.onlineOfficers}</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Floating Overlay: Live Parking Telemetry Sidebar Panel */}
        {showTelemetry && (
          <div className="absolute top-20 right-4 bottom-4 w-96 z-10 bg-white/97 backdrop-blur-xl border border-line rounded-2xl shadow-panel flex flex-col overflow-hidden">
            {/* Header */}
            <div className="p-4 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-brand-500" />
                <h3 className="text-sm font-display font-bold text-ink">Live Parking Telemetry</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTelemetry(false)}
                className="p-1 hover:bg-paper rounded-lg text-ink-400 hover:text-ink transition-colors"
                title="Close telemetry panel"
                aria-label="Close telemetry panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Pills and Vehicle Type Pills */}
            <div className="px-4 py-3 border-b border-line bg-paper/60 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-ink-400">Status</span>
                <div className="flex items-center bg-white border border-line rounded-xl p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      filterMode === 'all' ? 'bg-brand-500 text-white' : 'text-ink-600 hover:text-ink'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('critical')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      filterMode === 'critical' ? 'bg-signal-full text-white' : 'text-ink-600 hover:text-ink'
                    }`}
                  >
                    Critical
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('filling')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      filterMode === 'filling' ? 'bg-signal-limited text-white' : 'text-ink-600 hover:text-ink'
                    }`}
                  >
                    Filling
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-ink-400">Vehicle Type</span>
                <div className="flex items-center bg-white border border-line rounded-xl p-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleType('all')}
                    className={`px-2 py-1 rounded-lg font-semibold transition-colors ${
                      selectedVehicleType === 'all' ? 'bg-brand-500 text-white' : 'text-ink-600 hover:text-ink'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleType('twoWheeler')}
                    className={`px-2 py-1 rounded-lg font-semibold transition-colors ${
                      selectedVehicleType === 'twoWheeler' ? 'bg-brand-500 text-white' : 'text-ink-600 hover:text-ink'
                    }`}
                  >
                    2W
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleType('fourWheeler')}
                    className={`px-2 py-1 rounded-lg font-semibold transition-colors ${
                      selectedVehicleType === 'fourWheeler' ? 'bg-brand-500 text-white' : 'text-ink-600 hover:text-ink'
                    }`}
                  >
                    4W
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleType('heavyWheeler')}
                    className={`px-2 py-1 rounded-lg font-semibold transition-colors ${
                      selectedVehicleType === 'heavyWheeler' ? 'bg-brand-500 text-white' : 'text-ink-600 hover:text-ink'
                    }`}
                  >
                    HW
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable Telemetry Card List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
                    className="relative pl-4 pr-3.5 py-3.5 bg-white border border-line rounded-xl transition-all cursor-pointer hover:border-ink/15 hover:shadow-card-hover overflow-hidden"
                  >
                    <span className={`absolute left-0 top-0 bottom-0 w-1 ${color.bg}`} />

                    {/* Top Row: Title & Badge */}
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-semibold text-ink text-sm leading-snug">{space.title}</h4>
                          {space.pinkParking && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-pink-50 text-pink-600 border border-pink-200">
                              PINK
                            </span>
                          )}
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-paper text-ink-400 border border-line">
                            {space.parkingType || 'private'}
                          </span>
                        </div>
                        <p className="text-xs text-ink-400 mt-0.5">
                          {space.address?.city || 'Dehradun'} •{' '}
                          {displayMode === 'occupied' ? `${metric.occupied} / ${metric.total} occupied` : `${metric.available} / ${metric.total} spots free`}
                        </p>
                      </div>

                      {/* Available/Occupied Badge */}
                      <div className={`px-2.5 py-1.5 rounded-lg text-sm font-bold tabular-nums flex items-center gap-1 ${color.badgeBg} ${color.text}`}>
                        {displayMode === 'occupied' ? <MdCancel className="w-3.5 h-3.5" /> : <MdDirectionsCar className="w-3.5 h-3.5" />}
                        {displayMode === 'occupied' ? `${metric.occupied}/${metric.total}` : `${metric.available}/${metric.total}`}
                      </div>
                    </div>

                    {/* Prediction Badge */}
                    <div className="mb-2.5">
                      {metric.available <= 0 ? (
                        <div className="px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between bg-signal-full/10 text-signal-full">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Prediction:</span>
                          </span>
                          <span className="font-bold">FULL — No Free Spots</span>
                        </div>
                      ) : metric.estimatedFullMinutes !== null && metric.estimatedFullMinutes > 0 ? (
                        <div className="px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between bg-signal-limited/10 text-signal-limited">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Likely to fill in:</span>
                          </span>
                          <span className="font-bold">{formatPredictionTime(metric.estimatedFullMinutes)}</span>
                        </div>
                      ) : (
                        <div className="px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between bg-signal-available/10 text-signal-available">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Prediction:</span>
                          </span>
                          <span className="font-bold">Not Filling</span>
                        </div>
                      )}
                    </div>

                    {/* Vehicle Breakdown Mini Progress Bars */}
                    <div className="space-y-2 pt-2.5 border-t border-line">
                      {VEHICLE_TYPES.map((vt) => {
                        const b = space.vehicleBreakdown?.[vt];
                        const total = b?.total || 0;
                        const occupied = b?.occupied || 0;
                        const available = b?.available || 0;
                        const pct = total > 0 ? (occupied / total) * 100 : 0;
                        const barColor = pct >= 70 ? 'bg-signal-full' : pct >= 30 ? 'bg-signal-limited' : 'bg-signal-available';
                        return (
                          <div key={vt}>
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="text-ink-400 font-medium">{VEHICLE_TYPE_LABELS[vt]}</span>
                              <span className="text-ink font-semibold tabular-nums">
                                {available} / {total} free
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-paper rounded-full overflow-hidden">
                              <div className={`h-full ${barColor} transition-all duration-500`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {filteredParkings.length === 0 && (
                <div className="text-center py-10 bg-paper border border-line rounded-xl p-6">
                  <AlertTriangle className="w-8 h-8 text-ink-400/60 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-ink-600">No parkings match filter</p>
                  <p className="text-xs text-ink-400 mt-1">Try switching filter pill or clearing search</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Floating Overlay: Active Patrol Roster Panel */}
        {showOfficers && (
          <div className="absolute bottom-4 left-4 w-80 max-h-[380px] z-10 bg-white/97 backdrop-blur-xl border border-line rounded-2xl shadow-panel flex flex-col overflow-hidden">
            <div className="p-4 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MdLocalPolice className="w-5 h-5 text-ink" />
                <h3 className="text-sm font-display font-bold text-ink">Active Patrol Roster</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowOfficers(false)}
                className="p-1 hover:bg-paper rounded-lg text-ink-400 hover:text-ink transition-colors"
                title="Close patrol roster"
                aria-label="Close patrol roster"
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
                    className="p-3 bg-paper border border-line rounded-xl flex items-center justify-between hover:border-ink/15 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-white border border-line rounded-lg">
                        <Shield className="w-4 h-4 text-ink-600" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-ink leading-tight">{off.name}</p>
                        <p className="text-xs text-ink-400 flex items-center gap-1 mt-0.5">
                          <Radio className="w-3 h-3 text-ink-400" />
                          {formatLastSeen(off.lastLocationAt)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] px-2.5 py-1 rounded-full border font-semibold flex items-center gap-1.5 ${statusConfig.bg} ${statusConfig.text}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
                      {statusConfig.label}
                    </span>
                  </div>
                );
              })}
              {officers.length === 0 && (
                <div className="text-center py-6 text-ink-400 text-sm">No police officers currently registered in telemetry.</div>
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
            const isCritical = metric.capacityPercent >= 70;
            const markerColor =
              metric.capacityPercent >= 70
                ? 'text-signal-full border-signal-full'
                : metric.capacityPercent >= 30
                ? 'text-signal-limited border-signal-limited'
                : 'text-signal-available border-signal-available';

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
                    <span className="motion-safe:animate-ping absolute -top-1 -right-1 inline-flex h-3 w-3 rounded-full bg-signal-full opacity-75" />
                  )}

                  <div
                    className={`px-2.5 py-1 rounded-full border-2 bg-white font-bold text-xs shadow-card flex items-center gap-1 transition-transform group-hover:scale-110 ${markerColor}`}
                  >
                    {displayMode === 'occupied' ? <MdCancel className="w-3.5 h-3.5" /> : <MdDirectionsCar className="w-3.5 h-3.5" />}
                    <span className="tabular-nums">{displayMode === 'occupied' ? `${metric.occupied}/${metric.total}` : `${metric.available}/${metric.total}`}</span>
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
                  className={`p-1.5 rounded-full border-2 border-white shadow-card flex items-center justify-center cursor-pointer transition-transform hover:scale-125 ${statusConfig.dot}`}
                >
                  <Shield className="w-4 h-4 text-white" />
                </div>
              </Marker>
            );
          })}

          {/* My Current Location GPS Marker */}
          {myLocation && (
            <Marker longitude={myLocation.longitude} latitude={myLocation.latitude} anchor="center">
              <div className="relative flex items-center justify-center">
                <span className="motion-safe:animate-ping absolute inline-flex h-10 w-10 rounded-full bg-brand-400 opacity-75" />
                <div className="relative bg-brand-500 border-2 border-white rounded-full p-2.5 shadow-card">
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
              <div className="p-3 bg-white text-ink rounded-xl border border-line shadow-panel min-w-[220px]">
                <div className="flex items-center justify-between mb-2 border-b border-line pb-2">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-sm">{selectedParking.title}</h4>
                    <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-paper text-ink-400 font-bold border border-line">
                      {selectedParking.parkingType || 'private'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedParking(null)}
                    className="p-1 hover:bg-paper rounded-lg text-ink-400 hover:text-ink transition-colors"
                    title="Close parking popup"
                    aria-label="Close parking popup"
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
                        <span className="text-ink-400">Status:</span>
                        <span className={`font-bold ${popupColor.text}`}>{popupMetric.capacityPercent}% Occupied</span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-ink-400">{displayMode === 'occupied' ? 'Occupied:' : 'Available:'}</span>
                        <span className="font-semibold text-ink flex items-center gap-1 tabular-nums">
                          {displayMode === 'occupied' ? <MdCancel className="w-3.5 h-3.5" /> : <MdDirectionsCar className="w-3.5 h-3.5" />}
                          {displayMode === 'occupied' ? `${popupMetric.occupied} / ${popupMetric.total} spots` : `${popupMetric.available} / ${popupMetric.total} spots`}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-ink-400">Full Time Est:</span>
                        <span className="font-semibold text-signal-limited">
                          {popupMetric.estimatedFullMinutes && popupMetric.estimatedFullMinutes > 0
                            ? formatPredictionTime(popupMetric.estimatedFullMinutes)
                            : popupMetric.available <= 0
                            ? 'FULL'
                            : 'Not filling'}
                        </span>
                      </div>

                      <div className="flex justify-between">
                        <span className="text-ink-400">Filter:</span>
                        <span className="font-medium text-ink-600">
                          {selectedVehicleType === 'all'
                            ? 'All Vehicles'
                            : selectedVehicleType === 'twoWheeler'
                            ? '2-Wheeler'
                            : selectedVehicleType === 'fourWheeler'
                            ? '4-Wheeler'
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
              <div className="p-3 bg-white text-ink rounded-xl border border-line shadow-panel min-w-[180px]">
                <div className="flex items-center justify-between mb-2 border-b border-line pb-2">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-ink-600" />
                    <h4 className="font-semibold text-sm">{selectedOfficer.name}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOfficer(null)}
                    className="p-1 hover:bg-paper rounded-lg text-ink-400 hover:text-ink transition-colors"
                    title="Close officer popup"
                    aria-label="Close officer popup"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-ink-400">Status:</span>
                  <span className={`font-semibold capitalize ${OFFICER_STATUS_COLORS[selectedOfficer.status]?.text}`}>
                    {selectedOfficer.status}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-ink-400">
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
