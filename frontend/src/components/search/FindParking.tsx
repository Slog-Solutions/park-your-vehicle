import React, { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Map, { Marker, Popup, NavigationControl, MapRef } from 'react-map-gl';
import { useNavigate, useLocation } from 'react-router-dom';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import {
  MapPin,
  Car,
  Bike,
  Truck,
  LocateFixed,
  ArrowRight,
  X,
  Star,
  Info,
  Clock,
  Shield,
  Search,
  CheckCircle2,
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Sparkles,
  TrendingUp,
  Calendar,
  Tag,
} from 'lucide-react';
import SEO from '../SEO';
import { parkingService } from '../../services/parking.service';
import { searchLocation } from '../../utils/geocoding';
import { useSocket } from '../../context/SocketContext';
import { ParkingSpace } from '../../types/parking';

type PricingSlab = {
  fromHour?: number;
  toHour?: number;
  price?: number;
  type?: string;
};

type VehiclePricingEntry =
  | {
      slabs?: PricingSlab[];
      startingPrice?: number;
    }
  | number;

type VehicleCounts = {
  twoWheeler?: number;
  fourWheeler?: number;
  heavyWheeler?: number;
};

type ParkingLike = ParkingSpace & {
  title?: string;
  address?: {
    city?: string;
    street?: string;
  };
  status?: string;
  isOnline?: boolean;
  rating?: number;
  reviews?: any[];
  pricePerHour?: number;
  price?: number;
  discount?: number;
  parkingType?: string;
  vehicleSpots?: VehicleCounts;
  availableVehicleSpots?: VehicleCounts;
  vehicleAvailability?: VehicleCounts;
  intelligence?: {
    predictedMinSpots?: number;
    predictedMaxSpots?: number;
    demandLevel?: 'Low' | 'Moderate' | 'High';
    occupancyPct?: number;
    slotFullProbPct?: number | null;
    isHoliday?: boolean;
    holidayName?: string | null;
    isWeekend?: boolean;
    dayPattern?: string;
    isAiRecommended?: boolean;
    isMlBacked?: boolean;
    isValidated?: boolean;
    source?: string;
    updatedAt?: string;
  };
  pricing?: {
    hourly?: Record<string, VehiclePricingEntry | undefined>;
    day?: VehicleCounts;
    pass?: {
      weekly?: VehicleCounts;
      monthly?: VehicleCounts;
    };
  };
};

// Load Mapbox public token from environment variables
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';

// Set global Mapbox GL token directly if configured
if (MAPBOX_TOKEN) {
  mapboxgl.accessToken = MAPBOX_TOKEN;
}

const DEFAULT_VIEWPORT = {
  latitude: 28.6139,
  longitude: 77.209,
  zoom: 11,
};

function hasValidCoordinates(space: ParkingLike) {
  const coords = space?.location?.coordinates;
  return (
    Array.isArray(coords) &&
    coords.length >= 2 &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1])
  );
}

function isVisibleSpace(space: ParkingLike) {
  const status = String(space?.status || '').toLowerCase();
  const isOnline = typeof space?.isOnline === 'boolean' ? space.isOnline : true;
  const isApproved = !status || status === 'submitted';
  return isApproved && isOnline && hasValidCoordinates(space);
}

function normalizeLocationName(name: string): string {
  const n = name.trim().toLowerCase();
  if (n === 'bengaluru' || n === 'bangalore') return 'bengaluru';
  if (n === 'delhi' || n === 'new delhi' || n === 'delhi ncr' || n === 'ncr') return 'delhi';
  if (n === 'mumbai' || n === 'bombay') return 'mumbai';
  if (n === 'kolkata' || n === 'calcutta') return 'kolkata';
  if (n === 'chennai' || n === 'madras') return 'chennai';
  if (n === 'prayagraj' || n === 'allahabad') return 'prayagraj';
  if (n === 'varanasi' || n === 'banaras' || n === 'kashi') return 'varanasi';
  return n;
}

function matchesLocationQuery(space: ParkingLike, queryText: string): boolean {
  const raw = queryText.trim().toLowerCase();
  if (!raw) return true;

  const city = (space.address?.city || '').toLowerCase();
  const state = (space.address?.state || '').toLowerCase();
  const street = (space.address?.street || '').toLowerCase();
  const title = (space.title || space.name || '').toLowerCase();

  // 1. Direct text inclusion
  if (city.includes(raw) || street.includes(raw) || title.includes(raw) || state.includes(raw)) {
    return true;
  }

  // 2. City alias / synonym matching (e.g. Bengaluru <-> Bangalore, Delhi NCR <-> New Delhi)
  const normQuery = normalizeLocationName(raw);
  const normCity = normalizeLocationName(city);
  if (normQuery && normCity && (normCity.includes(normQuery) || normQuery.includes(normCity))) {
    return true;
  }

  // 3. Word token matching (e.g. if query is "JP Nagar Bengaluru" or "Dehradun ISBT")
  const tokens = raw.split(/[\s,]+/).filter((t) => t.length > 2);
  if (tokens.length > 0) {
    const spaceText = `${city} ${state} ${street} ${title}`.toLowerCase();
    const tokenMatch = tokens.some((token) => {
      const normToken = normalizeLocationName(token);
      return spaceText.includes(token) || (normCity && normCity.includes(normToken));
    });
    if (tokenMatch) return true;
  }

  return false;
}

function getSpaceTitle(space: ParkingLike) {
  return space.title || space.name || 'Parking Space';
}

function getSpaceAddress(space: ParkingLike) {
  return space.address?.street || space.address?.city || 'Location near you';
}

export type PriceInfo = {
  amount: number;
  unit: string;
  unitKey?: 'hour' | 'day' | 'week' | 'month' | 'hours';
  span?: number;
};

function getHourlyRateFromEntry(entry: VehiclePricingEntry | undefined): PriceInfo | null {
  if (typeof entry === 'number') {
    return entry > 0 ? { amount: entry, unit: '/ hour', unitKey: 'hour' } : null;
  }
  if (!entry || typeof entry !== 'object') return null;

  if (typeof entry.startingPrice === 'number' && entry.startingPrice > 0) {
    return { amount: entry.startingPrice, unit: '/ hour', unitKey: 'hour' };
  }

  const slabs = Array.isArray(entry.slabs) ? entry.slabs : [];
  if (slabs.length === 0) return null;

  const sorted = [...slabs].sort((a, b) => Number(a.fromHour ?? 0) - Number(b.fromHour ?? 0));
  const positiveSlab = sorted.find((s) => Number(s.price ?? 0) > 0);
  if (!positiveSlab) return null;

  const amount = Number(positiveSlab.price);
  const span = Number(positiveSlab.toHour ?? 1) - Number(positiveSlab.fromHour ?? 0);
  const isMulti = positiveSlab.type === 'fixed' && span > 1;
  const unit = isMulti ? `/ ${span} hrs` : '/ hour';
  return { amount, unit, unitKey: isMulti ? 'hours' : 'hour', span };
}

export type VehicleFilterType = 'all' | 'car' | 'bike' | 'heavy';

function getSpacePriceInfo(space: ParkingLike, vehicleType: VehicleFilterType): PriceInfo {
  const pricing = space.pricing;

  if (vehicleType === 'all') {
    const order: Array<keyof VehicleCounts> = ['fourWheeler', 'twoWheeler', 'heavyWheeler'];
    if (pricing?.hourly) {
      for (const k of order) {
        if (pricing.hourly[k]) {
          const hourly = getHourlyRateFromEntry(pricing.hourly[k]);
          if (hourly) return hourly;
        }
      }
    }
    if (pricing?.day) {
      for (const k of order) {
        const dayVal = Number(pricing.day[k] ?? 0);
        if (dayVal > 0) return { amount: dayVal, unit: '/ day', unitKey: 'day' };
      }
    }
    if (pricing?.pass?.weekly) {
      for (const k of order) {
        const weeklyVal = Number(pricing.pass.weekly[k] ?? 0);
        if (weeklyVal > 0) return { amount: weeklyVal, unit: '/ week', unitKey: 'week' };
      }
    }
    if (pricing?.pass?.monthly) {
      for (const k of order) {
        const monthlyVal = Number(pricing.pass.monthly[k] ?? 0);
        if (monthlyVal > 0) return { amount: monthlyVal, unit: '/ month', unitKey: 'month' };
      }
    }
    const flat = Number(space.priceParking ?? space.pricePerHour ?? space.price ?? 0);
    return { amount: flat > 0 ? flat : 0, unit: '/ hour', unitKey: 'hour' };
  }

  const key: keyof VehicleCounts =
    vehicleType === 'bike'
      ? 'twoWheeler'
      : vehicleType === 'heavy'
      ? 'heavyWheeler'
      : 'fourWheeler';

  if (pricing) {
    if (pricing.hourly && pricing.hourly[key]) {
      const hourly = getHourlyRateFromEntry(pricing.hourly[key]);
      if (hourly) return hourly;
    }

    if (pricing.day && Number(pricing.day[key] ?? 0) > 0) {
      return { amount: Number(pricing.day[key]), unit: '/ day', unitKey: 'day' };
    }

    if (pricing.pass?.weekly && Number(pricing.pass.weekly[key] ?? 0) > 0) {
      return { amount: Number(pricing.pass.weekly[key]), unit: '/ week', unitKey: 'week' };
    }

    if (pricing.pass?.monthly && Number(pricing.pass.monthly[key] ?? 0) > 0) {
      return { amount: Number(pricing.pass.monthly[key]), unit: '/ month', unitKey: 'month' };
    }
  }

  const flat = Number(space.priceParking ?? space.pricePerHour ?? space.price ?? 0);
  return { amount: flat > 0 ? flat : 0, unit: '/ hour', unitKey: 'hour' };
}

function formatPriceUnit(priceInfo: PriceInfo, t: any): string {
  if (priceInfo.unitKey === 'hour') return t('findParking.perHour', '/ hour');
  if (priceInfo.unitKey === 'day') return t('findParking.perDay', '/ day');
  if (priceInfo.unitKey === 'week') return t('findParking.perWeek', '/ week');
  if (priceInfo.unitKey === 'month') return t('findParking.perMonth', '/ month');
  if (priceInfo.unitKey === 'hours') {
    return t('findParking.perHours', { count: priceInfo.span ?? 1, defaultValue: `/ ${priceInfo.span} hrs` });
  }
  return priceInfo.unit;
}

function supportsVehicleType(space: ParkingLike, vehicleType: VehicleFilterType): boolean {
  if (!isVisibleSpace(space)) return false;

  // When 'all' is selected: show all spaces that have general availability
  if (vehicleType === 'all') {
    if (typeof space.availableSpots === 'number' && space.availableSpots <= 0) {
      const availObj = space.availableVehicleSpots || space.vehicleAvailability;
      if (availObj) {
        const hasAnyAvail =
          Number(availObj.twoWheeler ?? 0) > 0 ||
          Number(availObj.fourWheeler ?? 0) > 0 ||
          Number(availObj.heavyWheeler ?? 0) > 0;
        return hasAnyAvail;
      }
      return false;
    }
    return true;
  }

  const key: keyof VehicleCounts =
    vehicleType === 'bike'
      ? 'twoWheeler'
      : vehicleType === 'heavy'
      ? 'heavyWheeler'
      : 'fourWheeler';

  const spots = space.vehicleSpots;
  const availObj = space.availableVehicleSpots || space.vehicleAvailability;

  // 1. Specific vehicle type availability check:
  // If the space provides available spots breakdown for vehicle types, verify this type has free spots
  if (availObj && typeof availObj[key] !== 'undefined') {
    const availCount = Number(availObj[key] ?? 0);
    if (availCount <= 0) {
      return false;
    }
  }

  // 2. Configured total spots check for this vehicle type
  const hasConfiguredSpots =
    spots != null &&
    (Number(spots.twoWheeler ?? 0) > 0 ||
      Number(spots.fourWheeler ?? 0) > 0 ||
      Number(spots.heavyWheeler ?? 0) > 0);

  if (hasConfiguredSpots) {
    const totalForType = Number(spots?.[key] ?? 0);
    if (totalForType <= 0) {
      return false;
    }
  }

  // 3. Overall space availability check (if availableSpots is 0 and no per-type count available)
  if (!availObj || typeof availObj[key] === 'undefined') {
    if (typeof space.availableSpots === 'number' && space.availableSpots <= 0) {
      return false;
    }
  }

  // 4. Configured pricing check per vehicle type (if spots weren't configured individually)
  const hourly = space.pricing?.hourly;
  const day = space.pricing?.day;
  const hasConfiguredHourly =
    hourly != null &&
    (['twoWheeler', 'fourWheeler', 'heavyWheeler'] as const).some((k) => {
      const entry = hourly[k];
      if (typeof entry === 'number') return entry > 0;
      return Array.isArray(entry?.slabs) && entry.slabs.length > 0;
    });
  const hasConfiguredDay =
    day != null &&
    (Number(day.twoWheeler ?? 0) > 0 ||
      Number(day.fourWheeler ?? 0) > 0 ||
      Number(day.heavyWheeler ?? 0) > 0);

  if (hasConfiguredHourly || hasConfiguredDay) {
    const hourlyForKey = getHourlyRateFromEntry(hourly?.[key]);
    const dayForKey = Number(day?.[key] ?? 0) > 0;
    if (!hourlyForKey && !dayForKey) {
      return false;
    }
  }

  // 5. Fallback for generic spaces without vehicle-type breakdown
  const generalAvailable = typeof space.availableSpots === 'number' ? space.availableSpots : 1;
  return generalAvailable > 0;
}

function getAvailableVehicleSpotsCount(space: ParkingLike, vehicleType: VehicleFilterType): number {
  if (vehicleType === 'all') {
    return Number(space.availableSpots ?? space.totalSpots ?? 0);
  }

  const key: keyof VehicleCounts =
    vehicleType === 'bike'
      ? 'twoWheeler'
      : vehicleType === 'heavy'
      ? 'heavyWheeler'
      : 'fourWheeler';

  const availObj = space.availableVehicleSpots || space.vehicleAvailability;
  if (availObj && typeof availObj[key] !== 'undefined') {
    return Number(availObj[key] ?? 0);
  }
  const spots = space.vehicleSpots;
  if (spots && typeof spots[key] !== 'undefined') {
    const totalForType = Number(spots[key] ?? 0);
    if (totalForType <= 0) return 0;
    if (typeof space.availableSpots === 'number') {
      return Math.min(space.availableSpots, totalForType);
    }
    return totalForType;
  }
  return Number(space.availableSpots ?? space.totalSpots ?? 0);
}

function getTotalVehicleSpotsCount(space: ParkingLike, vehicleType: VehicleFilterType): number {
  if (vehicleType === 'all') {
    return Number(space.totalSpots ?? 0);
  }

  const key: keyof VehicleCounts =
    vehicleType === 'bike'
      ? 'twoWheeler'
      : vehicleType === 'heavy'
      ? 'heavyWheeler'
      : 'fourWheeler';

  const spots = space.vehicleSpots;
  if (spots && typeof spots[key] !== 'undefined' && Number(spots[key]) > 0) {
    return Number(spots[key]);
  }
  return Number(space.totalSpots ?? 0);
}

const fallbackParkingPhotos = [
  'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1590674899484-d5640e854abe?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1470224114660-3f6686c562eb?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1573348722427-f1d6819fdf98?auto=format&fit=crop&w=1200&q=85',
  'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=1200&q=85',
];

function getSpacePhotos(space: ParkingLike | null): string[] {
  if (!space) return fallbackParkingPhotos;
  const rawPhotos = space.photos && Array.isArray(space.photos) && space.photos.length > 0
    ? space.photos.filter(Boolean)
    : [];

  const normalized = rawPhotos.map((p) => {
    if (typeof p === 'string') {
      if (p.startsWith('http://') || p.startsWith('https://')) return p;
      if (p.startsWith('/')) return `${window.location.origin}${p}`;
      return p;
    }
    if (typeof p === 'object' && p !== null) {
      return (p as any).url || (p as any).path || '';
    }
    return '';
  }).filter(Boolean);

  if (normalized.length > 1) return normalized;
  if (normalized.length === 1) {
    return [normalized[0], fallbackParkingPhotos[1], fallbackParkingPhotos[2], fallbackParkingPhotos[3]];
  }
  return fallbackParkingPhotos;
}

function calculateDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistanceAway(km: number): string {
  if (km < 1) {
    return `${Math.max(10, Math.round(km * 1000))} m away`;
  }
  return `${km.toFixed(1)} km away`;
}

export default function FindParking() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const socket = useSocket();
  const mapRef = useRef<MapRef | null>(null);

  const [loading, setLoading] = useState(true);
  const [spaces, setSpaces] = useState<ParkingLike[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<ParkingLike | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  type StatusInfo =
    | { type: 'all' }
    | { type: 'coords' }
    | { type: 'currentLocation' }
    | { type: 'locationError' }
    | { type: 'query'; query: string };

  const [statusInfo, setStatusInfo] = useState<StatusInfo>({ type: 'all' });

  const renderStatusText = () => {
    switch (statusInfo.type) {
      case 'coords':
        return t('findParking.statusCoords', 'Showing parking near your coordinates');
      case 'currentLocation':
        return t('findParking.statusCurrentLocation', 'Showing parking near your current location');
      case 'locationError':
        return t('findParking.statusLocationError', 'Could not access device location. Showing all spaces.');
      case 'query':
        return t('findParking.statusQuery', {
          query: statusInfo.query,
          defaultValue: `Showing parking in "${statusInfo.query}"`,
        });
      case 'all':
      default:
        return t('findParking.statusAll', 'Showing all available parking spaces');
    }
  };
  const [viewport, setViewport] = useState(DEFAULT_VIEWPORT);

  // Search input state
  const [searchInput, setSearchInput] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleFilterType>('all');
  const [arrivalTime, setArrivalTime] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [expandedSpotsSpaceId, setExpandedSpotsSpaceId] = useState<string | null>(null);
  const [expandedInfoSpaceId, setExpandedInfoSpaceId] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [geoSuggestions, setGeoSuggestions] = useState<
    Array<{ placeName: string; latitude: number; longitude: number }>
  >([]);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const sidebarListRef = useRef<HTMLDivElement | null>(null);

  const scrollSidebarToTop = () => {
    if (!sidebarListRef.current) return;
    if (typeof sidebarListRef.current.scrollTo === 'function') {
      sidebarListRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      sidebarListRef.current.scrollTop = 0;
    }
  };

  // Toggle whether sidebar list is open or closed
  const [isListOpen, setIsListOpen] = useState(true);

  // Mobile toggle between list and map
  const [mobileView, setMobileView] = useState<'split' | 'list' | 'map'>('split');
  const [popupPhotoIndex, setPopupPhotoIndex] = useState(0);
  const [isFullPhotoModalOpen, setIsFullPhotoModalOpen] = useState(false);
  const [fullPhotoModalIndex, setFullPhotoModalIndex] = useState(0);

  useEffect(() => {
    setPopupPhotoIndex(0);
    setFullPhotoModalIndex(0);
  }, [selectedSpace?._id]);

  useEffect(() => {
    if (!isFullPhotoModalOpen || !selectedSpace) return;
    const photos = getSpacePhotos(selectedSpace);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullPhotoModalOpen(false);
      } else if (e.key === 'ArrowLeft') {
        setFullPhotoModalIndex((prev) => (prev > 0 ? prev - 1 : photos.length - 1));
      } else if (e.key === 'ArrowRight') {
        setFullPhotoModalIndex((prev) => (prev < photos.length - 1 ? prev + 1 : 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullPhotoModalOpen, selectedSpace]);

  const isMountedRef = useRef(true);
  const searchEpochRef = useRef(0);
  const lastLocationSearchRef = useRef<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const getIsoWindow = (overrideStart?: string, overrideEnd?: string) => {
    const startVal = overrideStart !== undefined ? overrideStart : arrivalTime;
    const endVal = overrideEnd !== undefined ? overrideEnd : departureTime;
    const startIso = startVal ? new Date(startVal).toISOString() : undefined;
    const endIso = endVal ? new Date(endVal).toISOString() : undefined;
    return { startIso, endIso };
  };

  const loadSpaces = async (
    lat?: number,
    lng?: number,
    queryText?: string,
    requestEpoch?: number,
    overrideStart?: string,
    overrideEnd?: string
  ) => {
    try {
      setLoading(true);
      let nextSpaces: ParkingLike[] = [];
      const { startIso, endIso } = getIsoWindow(overrideStart, overrideEnd);

      if (lat != null && lng != null) {
        const data =
          startIso && endIso
            ? await parkingService.getNearbySpaces(lat, lng, startIso, endIso)
            : await parkingService.getNearbySpaces(lat, lng);
        nextSpaces = (data || []).filter(isVisibleSpace);
      } else {
        const all =
          startIso && endIso
            ? await parkingService.getAllSpaces(startIso, endIso)
            : await parkingService.getAllSpaces();
        nextSpaces = (all || []).filter(isVisibleSpace);
      }

      // If text query was given, strictly match spaces for this query/city
      if (queryText) {
        const all =
          startIso && endIso
            ? await parkingService.getAllSpaces(startIso, endIso)
            : await parkingService.getAllSpaces();
        const allVisible = (all || []).filter(isVisibleSpace);
        const textMatches = allVisible.filter((s) => matchesLocationQuery(s, queryText));

        if (nextSpaces.length > 0) {
          // If geo search returned spaces, filter them by query or merge text matches
          const geoAndText = nextSpaces.filter((s) => matchesLocationQuery(s, queryText));
          if (geoAndText.length > 0) {
            nextSpaces = geoAndText;
          }
          const existingIds = new Set(nextSpaces.map((s) => String(s._id)));
          for (const s of textMatches) {
            if (!existingIds.has(String(s._id))) {
              nextSpaces.push(s);
            }
          }
        } else {
          // If geo search returned 0 (e.g. outside default radius), use text/city matches for this location
          nextSpaces = textMatches;
        }
      }

      if (!isMountedRef.current || (requestEpoch != null && requestEpoch !== searchEpochRef.current)) {
        return;
      }

      setSpaces(nextSpaces);

      if (nextSpaces.length > 0) {
        const first = nextSpaces[0];
        setSelectedSpace(first);
        if (lat == null || lng == null) {
          setViewport({
            latitude: first.location.coordinates[1],
            longitude: first.location.coordinates[0],
            zoom: 11,
          });
        }
      } else {
        setSelectedSpace(null);
      }
    } catch (error) {
      if (!isMountedRef.current || (requestEpoch != null && requestEpoch !== searchEpochRef.current)) {
        return;
      }
      console.error('Failed to fetch parking spaces', error);
      setSpaces([]);
      setSelectedSpace(null);
    } finally {
      if (isMountedRef.current && (requestEpoch == null || requestEpoch === searchEpochRef.current)) {
        setLoading(false);
        setTimeout(() => {
          mapRef.current?.resize();
        }, 200);
      }
    }
  };

  /**
   * Requests browser geolocation and loads nearby parking spaces,
   * falling back to all parking spaces if permission is denied or unavailable.
   */
  const requestCurrentLocationSpaces = (epoch: number, overrideStart?: string, overrideEnd?: string) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setUserLocation(null);
      setStatusInfo({ type: 'all' });
      loadSpaces(undefined, undefined, undefined, epoch, overrideStart, overrideEnd);
      return;
    }

    setIsLocating(true);
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (!isMountedRef.current || searchEpochRef.current !== epoch) return;
        setIsLocating(false);
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setUserLocation(coords);
        setViewport({
          latitude: coords.lat,
          longitude: coords.lng,
          zoom: 13,
        });
        setStatusInfo({ type: 'currentLocation' });
        await loadSpaces(coords.lat, coords.lng, undefined, epoch, overrideStart, overrideEnd);
      },
      () => {
        if (!isMountedRef.current || searchEpochRef.current !== epoch) return;
        setIsLocating(false);
        setUserLocation(null);
        setStatusInfo({ type: 'locationError' });
        loadSpaces(undefined, undefined, undefined, epoch, overrideStart, overrideEnd);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleVehicleChange = (nextType: VehicleFilterType) => {
    setVehicleType(nextType);
    const params = new URLSearchParams(location.search);
    if (params.get('vehicleType') !== nextType) {
      params.set('vehicleType', nextType);
      navigate({ search: params.toString() }, { replace: true });
    }
  };

  // Keep the URL in sync with what the user actually searched, so a page refresh
  // restores THAT search (or "all") instead of a stale ?q= from an earlier visit.
  const syncUrl = (query: string, coords?: { lat: number; lng: number }) => {
    const params = new URLSearchParams(location.search);
    params.delete('q');
    params.delete('lat');
    params.delete('lng');
    if (coords) {
      params.set('lat', String(coords.lat));
      params.set('lng', String(coords.lng));
    } else if (query) {
      params.set('q', query);
    }
    // Pre-register the key so the URL-init effect doesn't reload what we already loaded
    lastLocationSearchRef.current = `${coords ? String(coords.lat) : ''}:${coords ? String(coords.lng) : ''}:${coords ? '' : query}:${params.get('startTime') || ''}:${params.get('endTime') || ''}`;
    navigate({ search: params.toString() }, { replace: true });
  };

  // Initialize from URL search parameters (?q=... or ?lat=...&lng=...)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const latParam = params.get('lat') || '';
    const lngParam = params.get('lng') || '';
    const qParam = params.get('q') || '';
    const vParam = params.get('vehicleType');
    const startTimeParam = params.get('startTime') || '';
    const endTimeParam = params.get('endTime') || '';

    setArrivalTime(startTimeParam);
    setDepartureTime(endTimeParam);

    if (vParam === 'all' || vParam === 'bike' || vParam === 'car' || vParam === 'heavy' || vParam === 'truck') {
      setVehicleType(vParam === 'truck' ? 'heavy' : (vParam as VehicleFilterType));
    } else {
      setVehicleType('all');
    }

    const locationKey = `${latParam}:${lngParam}:${qParam}:${startTimeParam}:${endTimeParam}`;
    if (lastLocationSearchRef.current === locationKey) {
      return;
    }
    lastLocationSearchRef.current = locationKey;

    if (qParam) {
      setSearchInput(qParam);
      setSelectedCity(qParam);
    } else {
      setSearchInput('');
      setSelectedCity('');
    }

    const epoch = ++searchEpochRef.current;
    setIsLocating(false);

    const initialize = async () => {
      if (latParam && lngParam) {
        const lat = parseFloat(latParam);
        const lng = parseFloat(lngParam);
        if (!isNaN(lat) && !isNaN(lng)) {
          setUserLocation({ lat, lng });
          setViewport({ latitude: lat, longitude: lng, zoom: 13 });
          setStatusInfo({ type: 'coords' });
          await loadSpaces(lat, lng, undefined, epoch, startTimeParam || undefined, endTimeParam || undefined);
          return;
        }
      }

      if (qParam) {
        setUserLocation(null);
        setStatusInfo({ type: 'query', query: qParam });
        try {
          const geoResults = await searchLocation(qParam);
          if (!isMountedRef.current || searchEpochRef.current !== epoch) return;
          if (geoResults && geoResults.length > 0) {
            const first = geoResults[0];
            setViewport({ latitude: first.latitude, longitude: first.longitude, zoom: 12 });
            await loadSpaces(first.latitude, first.longitude, qParam, epoch, startTimeParam || undefined, endTimeParam || undefined);
            return;
          }
        } catch (e) {
          console.warn('Geocoding search failed, fallback to all spaces', e);
        }
        await loadSpaces(undefined, undefined, qParam, epoch, startTimeParam || undefined, endTimeParam || undefined);
        return;
      }

      setUserLocation(null);
      requestCurrentLocationSpaces(epoch, startTimeParam || undefined, endTimeParam || undefined);
    };

    initialize();
  }, [location.search]);

  // Real-time socket updates for parking spots
  useEffect(() => {
    if (!socket) return;

    const handleParkingUpdate = (data: any) => {
      if (!data) return;

      const nextId = String(data.parkingId || data._id || data.id || '');
      if (!nextId) return;

      setSpaces((prev) => {
        const index = prev.findIndex((space) => String(space._id) === nextId);
        const merged = index >= 0 ? { ...prev[index], ...data } : ({ ...data } as ParkingLike);

        if (!isVisibleSpace(merged)) {
          if (index < 0) return prev;
          return prev.filter((space) => String(space._id) !== nextId);
        }

        if (index < 0) {
          return [merged, ...prev];
        }

        const copy = [...prev];
        copy[index] = merged;
        return copy;
      });

      setSelectedSpace((prev) => {
        if (!prev || String(prev._id) !== nextId) return prev;
        const merged = { ...prev, ...data } as ParkingLike;
        return isVisibleSpace(merged) ? merged : null;
      });
    };

    socket.on('parking-updated', handleParkingUpdate);
    socket.on('parking-released', handleParkingUpdate);

    return () => {
      socket.off('parking-updated', handleParkingUpdate);
      socket.off('parking-released', handleParkingUpdate);
    };
  }, [socket]);

  // Focus a space and fly map to it
  const focusSpace = (space: ParkingLike) => {
    setSelectedSpace(space);
    const newVp = {
      latitude: space.location.coordinates[1],
      longitude: space.location.coordinates[0],
      zoom: 14,
    };
    setViewport(newVp);
    mapRef.current?.flyTo({
      center: [newVp.longitude, newVp.latitude],
      zoom: 14,
      duration: 900,
    });
    scrollSidebarToTop();
  };

  // Geolocation trigger
  const useCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      alert(t('findParking.geoNotSupported', 'Location is not supported on this browser.'));
      return;
    }

    const epoch = ++searchEpochRef.current;
    requestCurrentLocationSpaces(epoch);
  };

  const resetToAllSpaces = () => {
    const epoch = ++searchEpochRef.current;
    setIsLocating(false);
    setSearchInput('');
    setSelectedCity('');
    setGeoSuggestions([]);
    setStatusInfo({ type: 'all' });
    syncUrl('');
    loadSpaces(undefined, undefined, undefined, epoch);
  };

  const runSearch = async (rawQuery: string) => {
    const query = rawQuery.trim();
    const epoch = ++searchEpochRef.current;
    setIsLocating(false);
    setShowSuggestions(false);
    syncUrl(query);
    if (!query) {
      setSelectedCity('');
      setStatusInfo({ type: 'all' });
      loadSpaces(undefined, undefined, undefined, epoch);
      return;
    }

    setSelectedCity(query);
    setStatusInfo({ type: 'query', query });
    try {
      const geoResults = await searchLocation(query);
      if (!isMountedRef.current || searchEpochRef.current !== epoch) return;
      if (geoResults && geoResults.length > 0) {
        const first = geoResults[0];
        setViewport({ latitude: first.latitude, longitude: first.longitude, zoom: 12 });
        mapRef.current?.flyTo({
          center: [first.longitude, first.latitude],
          zoom: 12,
          duration: 1000,
        });
        await loadSpaces(first.latitude, first.longitude, query, epoch);
      } else {
        await loadSpaces(undefined, undefined, query, epoch);
      }
    } catch {
      await loadSpaces(undefined, undefined, query, epoch);
    }
  };

  // Handle search form submission in top bar
  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(searchInput);
  };

  const cities = ['Bengaluru', 'Delhi NCR', 'Indiranagar', 'Mumbai', 'Pune', 'Dehradun'];

  const filteredSpaces = React.useMemo(() => {
    return spaces.filter((space) => supportsVehicleType(space, vehicleType));
  }, [spaces, vehicleType]);

  // Reorder spaces so AI Recommended is always first, and any user-selected space moves to the top
  const displaySpaces = React.useMemo(() => {
    const aiIdx = filteredSpaces.findIndex((s) => s.intelligence?.isAiRecommended);
    const aiOrdered =
      aiIdx > 0
        ? [filteredSpaces[aiIdx], ...filteredSpaces.filter((_, idx) => idx !== aiIdx)]
        : filteredSpaces;

    if (!selectedSpace) return aiOrdered;
    const selectedIndex = aiOrdered.findIndex((s) => s._id === selectedSpace._id);
    if (selectedIndex <= 0) return aiOrdered;
    const selected = aiOrdered[selectedIndex];
    const rest = aiOrdered.filter((_, idx) => idx !== selectedIndex);
    return [selected, ...rest];
  }, [filteredSpaces, selectedSpace?._id]);

  useEffect(() => {
    if (selectedSpace) {
      scrollSidebarToTop();
    }
  }, [selectedSpace?._id]);

  // Keep selectedSpace aligned with the active vehicle filter
  useEffect(() => {
    if (selectedSpace && !supportsVehicleType(selectedSpace, vehicleType)) {
      const nextSpace = filteredSpaces[0] ?? null;
      setSelectedSpace(nextSpace);
      if (nextSpace && hasValidCoordinates(nextSpace)) {
        setViewport((prev) => ({
          ...prev,
          latitude: nextSpace.location.coordinates[1],
          longitude: nextSpace.location.coordinates[0],
        }));
        mapRef.current?.flyTo({
          center: [nextSpace.location.coordinates[0], nextSpace.location.coordinates[1]],
          zoom: 14,
          duration: 600,
        });
      }
    } else if (!selectedSpace && filteredSpaces.length > 0) {
      const first = filteredSpaces[0];
      setSelectedSpace(first);
      if (first && hasValidCoordinates(first)) {
        setViewport((prev) => ({
          ...prev,
          latitude: first.location.coordinates[1],
          longitude: first.location.coordinates[0],
        }));
      }
    }
  }, [vehicleType, filteredSpaces]);

  // Fetch location suggestions while typing
  useEffect(() => {
    const q = searchInput.trim();
    if (!showSuggestions || q.length < 2) {
      setGeoSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const results = await searchLocation(q);
        if (!cancelled) {
          setGeoSuggestions(Array.isArray(results) ? results.slice(0, 5) : []);
        }
      } catch {
        if (!cancelled) setGeoSuggestions([]);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchInput, showSuggestions]);

  // Close suggestions when clicking outside or pressing Escape
  useEffect(() => {
    if (!showSuggestions) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowSuggestions(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [showSuggestions]);

  type SearchSuggestionItem = {
    key: string;
    label: string;
    subtitle: string;
    fillText: string;
    lat?: number;
    lng?: number;
  };

  const suggestionItems: SearchSuggestionItem[] = (() => {
    const q = searchInput.trim().toLowerCase();
    const items: SearchSuggestionItem[] = [];
    const seen = new Set<string>();

    const pushUnique = (item: SearchSuggestionItem) => {
      const k = item.fillText.trim().toLowerCase();
      if (!k || seen.has(k)) return;
      seen.add(k);
      items.push(item);
    };

    if (q) {
      spaces
        .filter((s) => {
          const title = getSpaceTitle(s).toLowerCase();
          const addr = getSpaceAddress(s).toLowerCase();
          const city = (s.address?.city || '').toLowerCase();
          return title.includes(q) || addr.includes(q) || city.includes(q);
        })
        .slice(0, 3)
        .forEach((s) => {
          const title = getSpaceTitle(s);
          pushUnique({
            key: `space-${s._id}`,
            label: title,
            subtitle: getSpaceAddress(s),
            fillText: title,
            lat: s.location.coordinates[1],
            lng: s.location.coordinates[0],
          });
        });
    }

    geoSuggestions.forEach((g, idx) => {
      const parts = (g.placeName || '').split(',');
      const label = parts[0]?.trim() || g.placeName;
      const subtitle = parts.slice(1).join(',').trim() || 'Location';
      pushUnique({
        key: `geo-${idx}-${g.placeName}`,
        label,
        subtitle,
        fillText: g.placeName,
        lat: g.latitude,
        lng: g.longitude,
      });
    });

    cities
      .filter((c) => !q || c.toLowerCase().includes(q))
      .forEach((c) => {
        pushUnique({
          key: `city-${c}`,
          label: c,
          subtitle: t('findParking.popularCity', 'Popular city'),
          fillText: c,
        });
      });

    return items.slice(0, 8);
  })();

  const handleSelectSuggestion = async (item: SearchSuggestionItem) => {
    setSearchInput(item.fillText);
    setShowSuggestions(false);
    setSelectedCity(item.fillText);
    setStatusInfo({ type: 'query', query: item.fillText });
    syncUrl(item.fillText);

    if (item.lat != null && item.lng != null) {
      const epoch = ++searchEpochRef.current;
      setIsLocating(false);
      setViewport({ latitude: item.lat, longitude: item.lng, zoom: 12 });
      mapRef.current?.flyTo({
        center: [item.lng, item.lat],
        zoom: 12,
        duration: 1000,
      });
      await loadSpaces(item.lat, item.lng, item.fillText, epoch);
      return;
    }

    await runSearch(item.fillText);
  };

  return (
    <>
      <SEO
        title="Find Parking Near You | ParkYourVehicles"
        description="Browse available parking spaces near you on an interactive map. Compare hourly rates, check live slot availability, and book easily."
        url="https://parking.slogsolutions.com/find"
      />

      {/* Scoped CSS for Modern Mapbox Popup */}
      <style>{`
        .modern-map-popup .mapboxgl-popup-content {
          background: transparent !important;
          box-shadow: none !important;
          border: none !important;
          padding: 0 !important;
        }
        .modern-map-popup .mapboxgl-popup-tip {
          display: none !important;
        }
        .modern-map-popup .mapboxgl-popup-close-button {
          display: none !important;
        }
      `}</style>

      {/* FULL SCREEN CONTAINER (Edge to Edge, minus navbar height 80px) */}
      <div className="w-full h-[calc(100vh-80px)] flex flex-col bg-white dark:bg-slate-950 overflow-hidden text-[#111215] dark:text-slate-100 transition-colors">
        {/* ────────────────── MINIMAL TOP BAR (Matching Main Website) ────────────────── */}
        <header className="w-full px-6 py-3.5 bg-white dark:bg-slate-900 border-b border-[#E5E5E7] dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 flex-shrink-0 z-20">
          {/* Left: Clean Location Search Input + Near Me & Search Buttons */}
          <div ref={searchContainerRef} className="flex items-center gap-2.5 flex-1 min-w-[280px] max-w-[720px]">
            <form id="find-parking-search-form" onSubmit={handleSearchSubmit} className="relative flex-1">
              <input
                type="text"
                autoComplete="off"
                value={searchInput}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder={t('findParking.searchPlaceholder', 'Search destination, area or city...')}
                className="w-full h-[46px] pl-10 pr-9 rounded-[12px] border-2 border-[#E5E5E7] hover:border-[#ADB1B4] focus:border-[#E01E42] bg-white text-[14px] font-bold text-[#111215] placeholder:text-[#8E9299] placeholder:font-medium outline-none transition-all"
              />
              <Search className="w-4.5 h-4.5 text-[#64666C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              {searchInput && (
                <button
                  type="button"
                  onClick={resetToAllSpaces}
                  className="w-6 h-6 rounded-full bg-[#F6F6F5] hover:bg-[#E5E5E7] flex items-center justify-center text-[#64666C] hover:text-[#111215] absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              )}

              {/* Clickable Autocomplete Suggestions Dropdown */}
              {showSuggestions && suggestionItems.length > 0 && (
                <div
                  role="listbox"
                  aria-label={t('findParking.searchSuggestions', 'Search suggestions')}
                  className="absolute top-full left-0 right-0 mt-1.5 max-h-72 overflow-y-auto rounded-[14px] bg-white shadow-xl border-2 border-[#E5E5E7] py-1.5 z-50"
                >
                  {suggestionItems.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectSuggestion(item)}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#FFF2F4] transition-colors border-b border-[#F2F2F4] last:border-b-0 cursor-pointer"
                    >
                      <span className="w-8 h-8 rounded-[10px] bg-[#FFF2F4] text-[#E01E42] flex items-center justify-center flex-shrink-0">
                        <MapPin className="w-4 h-4 stroke-[2.2]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-bold text-[#111215]">
                          {item.label}
                        </div>
                        <div className="truncate text-[11px] font-medium text-[#64666C]">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </form>

            {/* Search Button */}
            <button
              type="submit"
              form="find-parking-search-form"
              className="h-[46px] px-4 rounded-[12px] bg-[#E01E42] hover:bg-[#c91839] text-white text-[13px] font-black flex items-center gap-1.5 transition-all cursor-pointer flex-shrink-0 shadow-xs active:scale-[0.99]"
            >
              <Search className="w-4 h-4 stroke-[2.5]" />
              <span className="hidden sm:inline">{t('findParking.search', 'Search')}</span>
            </button>

            {/* GPS Location Button (Matching Hero Button) */}
            <button
              type="button"
              onClick={useCurrentLocation}
              disabled={isLocating}
              className="h-[46px] px-4 rounded-[12px] bg-[#FFF2F4] hover:bg-[#FFE5E8] border border-[#E01E42]/20 text-[#E01E42] text-[13px] font-black flex items-center gap-2 transition-all cursor-pointer flex-shrink-0 active:scale-[0.99]"
            >
              <LocateFixed className={`w-4 h-4 stroke-[2.5] ${isLocating ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{t('findParking.nearMe', 'Near me')}</span>
            </button>
          </div>

          {/* Right: Vehicle Segmented Control + City Filter Pills */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Vehicle Mode Toggle (All, Car, Bike, Heavy) */}
            <div className="flex items-center p-1 rounded-[12px] bg-[#F6F6F5] border border-[#E5E5E7]">
              <button
                type="button"
                onClick={() => handleVehicleChange('all')}
                className={`flex items-center gap-1.5 h-8.5 px-3 rounded-[9px] text-[12px] font-black transition-all cursor-pointer ${
                  vehicleType === 'all'
                    ? 'bg-white text-[#E01E42] shadow-xs'
                    : 'text-[#575D64] hover:text-[#111215]'
                }`}
              >
                <span>{t('findParking.vehicleAll', 'All')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleVehicleChange('car')}
                className={`flex items-center gap-1.5 h-8.5 px-3 rounded-[9px] text-[12px] font-black transition-all cursor-pointer ${
                  vehicleType === 'car'
                    ? 'bg-white text-[#E01E42] shadow-xs'
                    : 'text-[#575D64] hover:text-[#111215]'
                }`}
              >
                <Car className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>{t('findParking.vehicleCar', 'Car')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleVehicleChange('bike')}
                className={`flex items-center gap-1.5 h-8.5 px-3 rounded-[9px] text-[12px] font-black transition-all cursor-pointer ${
                  vehicleType === 'bike'
                    ? 'bg-white text-[#E01E42] shadow-xs'
                    : 'text-[#575D64] hover:text-[#111215]'
                }`}
              >
                <Bike className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>{t('findParking.vehicleBike', 'Bike')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleVehicleChange('heavy')}
                className={`flex items-center gap-1.5 h-8.5 px-3 rounded-[9px] text-[12px] font-black transition-all cursor-pointer ${
                  vehicleType === 'heavy'
                    ? 'bg-white text-[#E01E42] shadow-xs'
                    : 'text-[#575D64] hover:text-[#111215]'
                }`}
              >
                <Truck className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>{t('findParking.vehicleHeavy', 'Heavy')}</span>
              </button>
            </div>

            {/* Quick Cities */}
            <div className="hidden xl:flex items-center gap-1.5">
              {cities.map((city) => {
                const isActive = selectedCity.toLowerCase() === city.toLowerCase();
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => {
                      setSearchInput(city);
                      runSearch(city);
                    }}
                    className={`h-9 px-3 rounded-[10px] text-[12px] font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#111215] text-white shadow-xs'
                        : 'bg-[#F6F6F5] hover:bg-[#EDEEEB] text-[#575D64] hover:text-[#111215]'
                    }`}
                  >
                    {t(`findParking.cities.${city}`, city)}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={resetToAllSpaces}
                className="h-9 px-3 rounded-[10px] text-[12px] font-bold bg-[#F6F6F5] hover:bg-[#EDEEEB] text-[#575D64] transition-all cursor-pointer"
              >
                {t('findParking.showAllCities', 'Show all')}
              </button>
            </div>

            {/* Mobile View Toggle */}
            <div className="flex lg:hidden bg-[#F6F6F5] rounded-[10px] p-1 border border-[#E5E5E7]">
              <button
                type="button"
                onClick={() => setMobileView('list')}
                className={`px-3 py-1 rounded-[8px] text-xs font-black transition-all ${
                  mobileView === 'list' ? 'bg-white shadow-xs text-[#E01E42]' : 'text-[#575D64]'
                }`}
              >
                {t('findParking.list', 'List')}
              </button>
              <button
                type="button"
                onClick={() => setMobileView('map')}
                className={`px-3 py-1 rounded-[8px] text-xs font-black transition-all ${
                  mobileView === 'map' ? 'bg-white shadow-xs text-[#E01E42]' : 'text-[#575D64]'
                }`}
              >
                {t('findParking.map', 'Map')}
              </button>
            </div>
          </div>
        </header>

        {/* ────────────────── MAIN SPLIT VIEW ────────────────── */}
        <div className="w-full flex-1 flex flex-col lg:flex-row overflow-hidden relative">
          {/* ════════════ LEFT SIDEBAR: Minimalist Parking Cards ════════════ */}
          <div
            className={`w-full lg:w-[440px] xl:w-[480px] h-full flex flex-col bg-[#F8F9FA] dark:bg-slate-950 border-r border-[#E5E5E7] dark:border-slate-800 flex-shrink-0 z-10 transition-all duration-300 ${
              !isListOpen ? 'hidden' : mobileView === 'map' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Sidebar Subheader with proper margin & typography */}
            <div className="px-6 py-4 bg-white dark:bg-slate-900 border-b border-[#E5E5E7] dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-black text-[#E01E42] uppercase tracking-[0.18em] block">
                  {t('findParking.parkingSpaces', 'PARKING SPACES')}
                </span>
                <span className="text-[14px] font-bold text-[#111215] truncate max-w-[240px] block mt-0.5">
                  {renderStatusText()}
                </span>
              </div>
              <div className="flex items-center">
                <span className="text-[12px] font-black text-[#111215] bg-[#F6F6F5] px-3 py-1 rounded-[10px] border-2 border-[#E5E5E7]">
                  {t('findParking.spotsFound', { count: displaySpaces.length, defaultValue: `${displaySpaces.length} spots found` })}
                </span>
              </div>
            </div>

            {/* Scrollable list of cards with generous breathing room */}
            <div ref={sidebarListRef} className="flex-1 overflow-y-auto p-5 space-y-4">
              {loading ? (
                <div className="py-24 flex flex-col items-center justify-center gap-3">
                  <div className="w-8 h-8 border-3 border-[#E01E42] border-t-transparent rounded-full animate-spin" />
                  <span className="text-[13px] font-bold text-[#575D64]">{t('findParking.loadingSpaces', 'Loading parking spaces...')}</span>
                </div>
              ) : displaySpaces.length === 0 ? (
                <div className="py-16 px-6 text-center rounded-2xl bg-white border-2 border-dashed border-[#E5E5E7] flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#FFF2F4] flex items-center justify-center text-[#E01E42]">
                    {vehicleType === 'bike' ? (
                      <Bike className="w-6 h-6 stroke-[2.2]" />
                    ) : vehicleType === 'heavy' ? (
                      <Truck className="w-6 h-6 stroke-[2.2]" />
                    ) : (
                      <Car className="w-6 h-6 stroke-[2.2]" />
                    )}
                  </div>
                  <div>
                    <h4 className="text-[16px] font-black text-[#111215]">
                      {t('findParking.noSpacesHeading', {
                        type:
                          vehicleType === 'all'
                            ? t('findParking.typeParking', 'parking')
                            : vehicleType === 'bike'
                            ? t('findParking.typeBike', 'bike')
                            : vehicleType === 'heavy'
                            ? t('findParking.typeHeavy', 'heavy vehicle')
                            : t('findParking.typeCar', 'car'),
                        defaultValue: `No ${vehicleType === 'all' ? 'parking' : vehicleType === 'bike' ? 'bike' : vehicleType === 'heavy' ? 'heavy vehicle' : 'car'} parking spaces found`,
                      })}
                    </h4>
                    <p className="text-[13px] font-medium text-[#575D64] mt-1 leading-relaxed">
                      {t('findParking.noSpacesDescription', 'Try searching another city, switching vehicle type, or viewing all spaces across India.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetToAllSpaces}
                    className="mt-1 h-10 px-5 rounded-[11px] bg-[#111215] hover:bg-black text-white text-[13px] font-black transition-all cursor-pointer shadow-xs"
                  >
                    {t('findParking.viewAllSpaces', 'View All Spaces')}
                  </button>
                </div>
              ) : (
                displaySpaces.map((space) => {
                  const isSelected = selectedSpace?._id === space._id;
                  const available = getAvailableVehicleSpotsCount(space, vehicleType);
                  const total = Number(space.totalSpots ?? 0);
                  const priceInfo = getSpacePriceInfo(space, vehicleType);
                  const isSpotsExpanded = expandedSpotsSpaceId === space._id;
                  const isInfoExpanded = expandedInfoSpaceId === space._id;
                  const vehicleSpots = space.vehicleSpots || {};
                  const availVehicleSpots = space.availableVehicleSpots || space.vehicleAvailability;
                  const intel = space.intelligence;
                  const isAiRecommended = Boolean(intel?.isAiRecommended);
                  const vehicleKey =
                    vehicleType === 'bike'
                      ? 'twoWheeler'
                      : vehicleType === 'heavy'
                      ? 'heavyWheeler'
                      : vehicleType === 'car'
                      ? 'fourWheeler'
                      : null;
                  const categoryTotal = vehicleKey ? Number(vehicleSpots[vehicleKey] ?? 0) : total;
                  const rawPredMin = intel?.predictedMinSpots ?? available;
                  const rawPredMax = intel?.predictedMaxSpots ?? available;
                  const scaleRatio =
                    vehicleType !== 'all' && categoryTotal > 0 && total > 0
                      ? categoryTotal / total
                      : 1;
                  const predMin = Math.max(
                    0,
                    Math.min(
                      categoryTotal > 0 ? categoryTotal : rawPredMin,
                      Math.round(rawPredMin * scaleRatio)
                    )
                  );
                  const predMax = Math.max(
                    predMin,
                    Math.min(
                      categoryTotal > 0 ? categoryTotal : rawPredMax,
                      Math.round(rawPredMax * scaleRatio)
                    )
                  );
                  const arrivalLabel = arrivalTime
                    ? `at ${new Date(arrivalTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                    : t('findParking.rightNow', 'right now');
                  const predictedRangeLabel =
                    intel?.isMlBacked
                      ? predMin === predMax
                        ? `${predMin} slots ${arrivalLabel}`
                        : `${predMin} – ${predMax} slots ${arrivalLabel}`
                      : `${available} slots (live)`;
                  const demandLevel = intel?.demandLevel || 'Low';
                  const coords = space.location?.coordinates;
                  const distanceLabel =
                    userLocation && Array.isArray(coords) && coords.length === 2
                      ? formatDistanceAway(
                          calculateDistanceKm(
                            userLocation.lat,
                            userLocation.lng,
                            Number(coords[1]),
                            Number(coords[0])
                          )
                        )
                      : null;
                  const windowHours =
                    arrivalTime && departureTime
                      ? Math.max(1, Math.ceil((new Date(departureTime).getTime() - new Date(arrivalTime).getTime()) / (1000 * 60 * 60)))
                      : 0;
                  const updatedAgoLabel = (() => {
                    if (!intel?.updatedAt) return t('findParking.updatedJustNow', 'Updated just now');
                    const mins = Math.max(0, Math.floor((Date.now() - new Date(intel.updatedAt).getTime()) / 60000));
                    return mins <= 0
                      ? t('findParking.updatedJustNow', 'Updated just now')
                      : t('findParking.updatedMinsAgo', { count: mins, defaultValue: `Updated ${mins} min ago` });
                  })();

                  return (
                    <div
                      key={space._id}
                      onClick={() => {
                        focusSpace(space);
                        setExpandedInfoSpaceId((prev) => (prev === space._id ? null : space._id));
                      }}
                      className={`w-full bg-white rounded-[20px] border-2 transition-all duration-200 p-5 cursor-pointer flex flex-col justify-between group relative ${
                        isAiRecommended ? 'mt-2.5' : ''
                      } ${
                        isSelected
                          ? 'border-[#111215] shadow-lg shadow-black/[0.04] ring-1 ring-[#111215]'
                          : isAiRecommended
                          ? 'border-[#E01E42] shadow-md shadow-[#E01E42]/[0.06] hover:shadow-lg'
                          : 'border-[#E5E5E7] hover:border-[#111215]/60 hover:shadow-md'
                      }`}
                    >
                      {/* Active indicator bar on left edge */}
                      {isSelected && (
                        <div className="absolute left-0 top-4 bottom-4 w-1.5 rounded-r-full bg-[#E01E42]" />
                      )}

                      {/* Floating AI Recommended Pill straddling top border */}
                      {isAiRecommended && (
                        <span className="absolute -top-3.5 left-5 inline-flex items-center gap-1.5 rounded-full bg-[#E01E42] px-3 py-1 text-[10.5px] font-black uppercase tracking-wider text-white shadow-sm shadow-[#E01E42]/30">
                          <Sparkles className="w-3 h-3" />
                          {t('findParking.aiRecommended', 'AI Recommended')}
                        </span>
                      )}

                      {/* Top Row: Thumbnail + Space Info */}
                      <div className="flex items-start gap-4">
                        {/* Thumbnail / Visual Box (Click to toggle Important Information) */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedInfoSpaceId((prev) => (prev === space._id ? null : space._id));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.stopPropagation();
                              setExpandedInfoSpaceId((prev) => (prev === space._id ? null : space._id));
                            }
                          }}
                          className="relative flex-shrink-0 cursor-pointer group/thumb"
                          title={isInfoExpanded ? t('findParking.closeDetails', 'Click to close details') : t('findParking.viewImportantDetails', 'Click to view important information')}
                          aria-label={t('findParking.viewImportantDetailsFor', { name: getSpaceTitle(space), defaultValue: `View important details for ${getSpaceTitle(space)}` })}
                        >
                          {space.photos && space.photos.length > 0 && space.photos[0] ? (
                            <img
                              src={space.photos[0]}
                              alt={getSpaceTitle(space)}
                              className="w-24 h-20 rounded-[14px] object-cover border border-[#E5E5E7] transition-all group-hover/thumb:scale-105 group-hover/thumb:border-[#111215]/40 shadow-xs"
                            />
                          ) : (
                            <div className="w-24 h-20 rounded-[14px] bg-[#FFF2F4] border border-[#E01E42]/20 flex flex-col items-center justify-center text-[#E01E42] transition-transform group-hover/thumb:scale-105">
                              {vehicleType === 'bike' ? (
                                <Bike className="w-6 h-6 stroke-[2.2]" />
                              ) : vehicleType === 'heavy' ? (
                                <Truck className="w-6 h-6 stroke-[2.2]" />
                              ) : (
                                <Car className="w-6 h-6 stroke-[2.2]" />
                              )}
                              <span className="text-[9px] font-black uppercase tracking-wider text-[#E01E42] mt-0.5">
                                {space.parkingType === 'home' ? t('findParking.home', 'Home') : t('findParking.spot', 'Spot')}
                              </span>
                            </div>
                          )}

                          {/* Quick Info Badge on Thumbnail */}
                          <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#111215] text-white flex items-center justify-center shadow-xs border border-white">
                            {isInfoExpanded ? (
                              <X className="w-2.5 h-2.5 stroke-[2.8]" />
                            ) : (
                              <Info className="w-2.5 h-2.5 stroke-[2.8]" />
                            )}
                          </span>
                        </div>

                        {/* Title & Category Details */}
                        <div className="flex-1 min-w-0">
                          {/* Category Tag & Live Status (NO PILL) */}
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-black tracking-[0.14em] uppercase text-[#64666C]">
                              {space.parkingType === 'home'
                                ? t('findParking.homeParking', 'Home Parking')
                                : space.parkingType === 'government'
                                ? t('findParking.govFacility', 'Gov Facility')
                                : t('findParking.privateSpace', 'Private Space')}
                              {vehicleType !== 'all' && (
                                <span className="ml-1.5 text-[#E01E42] font-black">
                                  {vehicleType === 'bike'
                                    ? t('findParking.bikeSpace', '• Bike Space')
                                    : vehicleType === 'heavy'
                                    ? t('findParking.heavySpace', '• Heavy Space')
                                    : t('findParking.carSpace', '• Car Space')}
                                </span>
                              )}
                            </span>

                            <div className="flex items-center gap-1.5 text-[11px] font-bold">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  available > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                                }`}
                              />
                              <span className={available > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                                {available > 0
                                  ? t('findParking.spotsFree', { count: available, defaultValue: `${available} spots free` })
                                  : t('findParking.fullyBooked', 'Fully booked')}
                              </span>
                            </div>
                          </div>

                          {/* Space Title */}
                          <h3 className="text-[18px] font-black text-[#111215] tracking-tight truncate leading-tight group-hover:text-[#E01E42] transition-colors">
                            {getSpaceTitle(space)}
                          </h3>

                          {/* Address */}
                          <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#575D64] mt-1">
                            <MapPin className="w-3.5 h-3.5 text-[#E01E42] flex-shrink-0 stroke-[2.2]" />
                            <span className="truncate">{getSpaceAddress(space)}</span>
                          </div>

                          {/* Price right below Address */}
                          <div className="flex items-baseline gap-1 mt-1.5">
                            <span className="text-[19px] font-black text-[#111215] tracking-tight leading-none">
                              {priceInfo.amount > 0
                                ? `₹${windowHours > 0 && priceInfo.unit === 'hr' ? priceInfo.amount * windowHours : priceInfo.amount}`
                                : t('findParking.freeRate', 'Free')}
                            </span>
                            {priceInfo.amount > 0 && (
                              <span className="text-[12px] font-bold text-[#64666C]">
                                {windowHours > 0 && priceInfo.unit === 'hr'
                                  ? `/ ${windowHours} ${windowHours === 1 ? 'hr' : 'hrs'}`
                                  : formatPriceUnit(priceInfo, t)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>


                      {/* AI Prediction 2x2 Grid (Lucide icons only, shown on every card) */}
                      <div className="mt-3.5 pt-3 border-t border-[#F2F2F4] grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="rounded-[12px] bg-[#F8F9FA] border border-[#EBECEF] px-3 py-2.5 flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-emerald-50 text-[#16A34A] flex items-center justify-center flex-shrink-0">
                            <CheckCircle2 className="w-4 h-4 stroke-[2.3]" />
                          </span>
                          <div className="min-w-0">
                            <span className="block text-[10.5px] font-semibold text-[#64666C] leading-tight">
                              {t('findParking.predictedAvailability', 'Parking Space Available')}
                            </span>
                            <span className="block text-[12px] font-black text-[#111215] truncate mt-0.5">
                              {predictedRangeLabel}
                            </span>
                          </div>
                        </div>

                        {distanceLabel ? (
                          <div className="rounded-[12px] bg-[#F8F9FA] border border-[#EBECEF] px-3 py-2.5 flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                              <MapPin className="w-4 h-4 stroke-[2.3]" />
                            </span>
                            <div className="min-w-0">
                              <span className="block text-[10.5px] font-semibold text-[#64666C] leading-tight">
                                {t('findParking.distanceFromYou', 'Distance')}
                              </span>
                              <span className="block text-[12px] font-black text-[#111215] truncate mt-0.5">
                                {distanceLabel}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              useCurrentLocation();
                            }}
                            className="rounded-[12px] bg-[#F8F9FA] hover:bg-[#FFF2F4] border border-[#EBECEF] hover:border-[#E01E42]/30 px-3 py-2.5 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                          >
                            <span className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                              <LocateFixed className="w-4 h-4 stroke-[2.3]" />
                            </span>
                            <div className="min-w-0">
                              <span className="block text-[10.5px] font-semibold text-[#64666C] leading-tight">
                                {t('findParking.distanceFromYou', 'Distance')}
                              </span>
                              <span className="block text-[12px] font-black text-[#E01E42] truncate mt-0.5">
                                {t('findParking.enableLocationDistance', 'Use my location')}
                              </span>
                            </div>
                          </button>
                        )}

                        <div
                          title={
                            demandLevel === 'High'
                              ? t('findParking.almostFullDesc', 'Parking is expected to be very busy. Booking early is recommended.')
                              : demandLevel === 'Moderate'
                              ? t('findParking.fillingUpDesc', 'Parking demand is increasing. Availability may become limited.')
                              : t('findParking.plentySpacesDesc', 'Parking is expected to be easily available.')
                          }
                          className={`rounded-[12px] border px-3 py-2.5 flex items-center gap-2.5 ${
                            demandLevel === 'High'
                              ? 'bg-[#FFF2F4] border-[#E01E42]/20'
                              : demandLevel === 'Moderate'
                              ? 'bg-amber-50/70 border-amber-200/80'
                              : 'bg-emerald-50/60 border-emerald-200/70'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                              demandLevel === 'High'
                                ? 'bg-white text-[#E01E42]'
                                : demandLevel === 'Moderate'
                                ? 'bg-white text-amber-600'
                                : 'bg-white text-emerald-600'
                            }`}
                          >
                            <TrendingUp className="w-4 h-4 stroke-[2.3]" />
                          </span>
                          <div className="min-w-0">
                            <span
                              className={`block text-[11.5px] font-bold leading-snug ${
                                demandLevel === 'High'
                                  ? 'text-[#E01E42]'
                                  : demandLevel === 'Moderate'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {demandLevel === 'High'
                                ? t('findParking.almostFullDesc', 'Parking is expected to be very busy. Booking early is recommended.')
                                : demandLevel === 'Moderate'
                                ? t('findParking.fillingUpDesc', 'Parking demand is increasing. Availability may become limited.')
                                : t('findParking.plentySpacesDesc', 'Parking is expected to be easily available.')}
                            </span>
                          </div>
                        </div>

                        {(() => {
                          const discountPct = Number(space.discount ?? 0);
                          const hasDiscount = discountPct > 0;
                          return (
                            <div
                              className={`rounded-[12px] border px-3 py-2.5 flex items-center gap-2.5 ${
                                hasDiscount
                                  ? 'bg-[#FFF2F4] border-[#E01E42]/20'
                                  : 'bg-[#F8F9FA] border-[#EBECEF]'
                              }`}
                            >
                              <span
                                className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                                  hasDiscount ? 'bg-white text-[#E01E42]' : 'bg-white text-[#575D64]'
                                }`}
                              >
                                <Tag className="w-4 h-4 stroke-[2.3]" />
                              </span>
                              <div className="min-w-0">
                                <span className="block text-[10.5px] font-semibold text-[#64666C] leading-tight">
                                  {hasDiscount
                                    ? t('findParking.specialOffer', 'Special Offer')
                                    : t('findParking.venueOffer', 'Discount')}
                                </span>
                                <span
                                  className={`block text-[12px] font-black truncate mt-0.5 ${
                                    hasDiscount ? 'text-[#E01E42]' : 'text-[#111215]'
                                  }`}
                                >
                                  {hasDiscount
                                    ? t('findParking.discountOff', { count: discountPct, defaultValue: `${discountPct}% OFF` })
                                    : t('findParking.noDiscount', 'Standard rate')}
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Bottom Row: Verified + Updated + Total Spots + Actions */}
                      <div className="mt-3.5 pt-3 border-t border-[#F0F0F2] flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold text-[#575D64]">
                          <span className="flex items-center gap-1">
                            <Shield className="w-3.5 h-3.5 text-[#575D64] stroke-[2.2]" />
                            {t('findParking.verified', 'Verified')}
                          </span>
                          <span className="text-[#D4D4D8]">|</span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[#E01E42] stroke-[2.2]" />
                            {updatedAgoLabel}
                          </span>
                          {total > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedSpotsSpaceId((prev) => (prev === space._id ? null : space._id));
                              }}
                              aria-expanded={isSpotsExpanded}
                              className={`rounded-[8px] border px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                                isSpotsExpanded
                                  ? 'bg-[#111215] border-[#111215] text-white'
                                  : 'bg-[#F6F6F5] border-[#E5E5E7] text-[#575D64] hover:border-[#111215]/40 hover:text-[#111215]'
                              }`}
                            >
                              <span>{t('findParking.totalSpots', { count: total, defaultValue: `${total} total spots` })}</span>
                              {isSpotsExpanded ? (
                                <ChevronUp className="w-3 h-3 stroke-[2.5]" />
                              ) : (
                                <ChevronDown className="w-3 h-3 stroke-[2.5]" />
                              )}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              focusSpace(space);
                              if (window.innerWidth < 1024) {
                                setMobileView('map');
                              }
                            }}
                            className="h-9 px-3 rounded-full border border-[#E5E5E7] hover:border-[#111215] bg-white text-[12px] font-bold text-[#111215] transition-all cursor-pointer flex items-center gap-1.5"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#E01E42] stroke-[2.2]" />
                            <span>{t('findParking.mapBtn', 'Map')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/parking-details/${space._id}`);
                            }}
                            className="h-9 px-5 rounded-full bg-[#E01E42] hover:bg-[#c91839] active:scale-[0.98] text-white text-[12px] font-black flex items-center gap-1.5 shadow-sm shadow-[#E01E42]/20 transition-all cursor-pointer"
                          >
                            <span>{t('findParking.book', 'Book')}</span>
                            <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                          </button>
                        </div>
                      </div>

                      {total > 0 && isSpotsExpanded && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2.5 grid grid-cols-3 gap-2 rounded-[12px] bg-[#F8F9FA] border border-[#E5E5E7] p-2.5"
                        >
                          {(
                            [
                              { key: 'twoWheeler', filter: 'bike', label: t('findParking.bikeLabel', 'Bike'), Icon: Bike },
                              { key: 'fourWheeler', filter: 'car', label: t('findParking.carLabel', 'Car'), Icon: Car },
                              { key: 'heavyWheeler', filter: 'heavy', label: t('findParking.heavyLabel', 'Heavy Vehicle'), Icon: Truck },
                            ] as const
                          ).map(({ key, filter, label, Icon }) => {
                            const count = Number(vehicleSpots[key] ?? 0);
                            return (
                              <div
                                key={key}
                                className={`flex flex-col rounded-[8px] px-2.5 py-1.5 transition-colors ${
                                  vehicleType === filter
                                    ? 'bg-[#FFF2F4] border-2 border-[#E01E42]'
                                    : 'bg-white border border-[#E5E5E7]'
                                }`}
                              >
                                <span className="flex items-center gap-1 text-[10px] font-bold text-[#64666C] uppercase">
                                  <Icon className="w-3 h-3 text-[#E01E42]" />
                                  {label}
                                </span>
                                <span className="text-[13px] font-black text-[#111215] mt-0.5">
                                  {t('findParking.spotsCount', { count, defaultValue: `${count} spots` })}
                                </span>
                                {availVehicleSpots && count > 0 && (
                                  <span className="text-[10px] font-semibold text-emerald-700">
                                    {t('findParking.freeCount', { count: Number(availVehicleSpots[key] ?? 0), defaultValue: `${Number(availVehicleSpots[key] ?? 0)} free` })}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Dropdown of Important Information & Features (Opens below when clicking on the parking) */}
                      {isInfoExpanded && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-3.5 rounded-[16px] bg-[#F8F9FA] border border-[#E5E5E7] p-4 text-[#111215] animate-in fade-in slide-in-from-top-2 duration-200"
                        >
                          {/* Dropdown Header with Close Option */}
                          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#E5E5E7]">
                            <div className="flex items-center gap-1.5">
                              <Info className="w-4 h-4 text-[#E01E42] stroke-[2.4]" />
                              <span className="text-[13px] font-black text-[#111215] tracking-tight">
                                {t('findParking.importantInfo', 'Important Information')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedInfoSpaceId(null);
                              }}
                              className="h-6.5 px-2.5 rounded-full bg-white hover:bg-[#F6F6F5] text-[#575D64] hover:text-[#111215] border border-[#E5E5E7] flex items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer shadow-xs active:scale-95"
                              aria-label={t('findParking.closeInformation', 'Close information')}
                              title={t('findParking.close', 'Close')}
                            >
                              <span>{t('findParking.close', 'Close')}</span>
                              <X className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                          </div>

                          {/* Key Highlights Grid */}
                          <div className="grid grid-cols-2 gap-2 text-[12px] mb-3">
                            {/* Timing */}
                            <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] flex flex-col">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[#E01E42]" />
                                {t('findParking.operatingHours', 'Operating Hours')}
                              </span>
                              <span className="text-[12px] font-extrabold text-[#111215] mt-0.5">
                                {t('findParking.access247', '24/7 Access')}
                              </span>
                            </div>

                            {/* Security */}
                            <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] flex flex-col">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider flex items-center gap-1">
                                <Shield className="w-3 h-3 text-emerald-600" />
                                {t('findParking.safetySecurity', 'Safety & Security')}
                              </span>
                              <span className="text-[12px] font-extrabold text-[#111215] mt-0.5">
                                {t('findParking.verifiedMonitored', 'Verified & Monitored')}
                              </span>
                            </div>

                            {/* Vehicle Eligibility */}
                            <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] flex flex-col">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider flex items-center gap-1">
                                {vehicleType === 'bike' ? (
                                  <Bike className="w-3 h-3 text-[#E01E42]" />
                                ) : vehicleType === 'heavy' ? (
                                  <Truck className="w-3 h-3 text-[#E01E42]" />
                                ) : (
                                  <Car className="w-3 h-3 text-[#E01E42]" />
                                )}
                                {t('findParking.vehiclesAllowed', 'Vehicles Allowed')}
                              </span>
                              <span className="text-[12px] font-extrabold text-[#111215] mt-0.5 truncate">
                                {[
                                  Number(space.vehicleSpots?.fourWheeler ?? 0) > 0 && t('findParking.allowedCars', 'Cars'),
                                  Number(space.vehicleSpots?.twoWheeler ?? 0) > 0 && t('findParking.allowedBikes', 'Bikes'),
                                  Number(space.vehicleSpots?.heavyWheeler ?? 0) > 0 && t('findParking.allowedHeavy', 'Heavy'),
                                ].filter(Boolean).join(', ') || t('findParking.allowedAll', 'All Vehicles')}
                              </span>
                            </div>

                            {/* Entry Method */}
                            <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] flex flex-col">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-[#16A34A]" />
                                {t('findParking.entryMethod', 'Entry Method')}
                              </span>
                              <span className="text-[12px] font-extrabold text-[#111215] mt-0.5">
                                {t('findParking.instantPass', 'Instant Digital Pass')}
                              </span>
                            </div>
                          </div>

                          {/* Full Location & Landmarks */}
                          <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] text-[11.5px] mb-2.5">
                            <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider block mb-0.5">
                              {t('findParking.exactLocation', 'Exact Location & Address')}
                            </span>
                            <span className="font-semibold text-[#111215] leading-snug block">
                              {getSpaceAddress(space)}
                            </span>
                            {(space as any).pincodeNumber && (
                              <span className="text-[10.5px] font-medium text-[#64666C] block mt-0.5">
                                {t('findParking.pincode', 'Pincode')}: {(space as any).pincodeNumber}
                              </span>
                            )}
                          </div>

                          {/* Space Amenities if available */}
                          {Array.isArray((space as any).amenities) && (space as any).amenities.length > 0 && (
                            <div className="mb-2.5">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider block mb-1">
                                {t('findParking.amenities', 'Available Amenities')}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {(space as any).amenities.map((amenity: string, i: number) => (
                                  <span
                                    key={i}
                                    className="px-2 py-0.5 bg-white border border-[#E5E5E7] rounded-md text-[11px] font-semibold text-[#575D64] capitalize"
                                  >
                                    {amenity.replace(/_/g, ' ')}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Host Guidelines / Description if available */}
                          {(space as any).description && (
                            <div className="text-[11.5px] text-[#575D64] bg-white rounded-[10px] p-2.5 border border-[#EBECEF]">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider block mb-0.5">
                                {t('findParking.guidelines', 'Space Guidelines & Rules')}
                              </span>
                              <p className="line-clamp-3 leading-relaxed text-[#111215]">
                                {(space as any).description}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ════════════ RIGHT PANEL: Edge-to-Edge Mapbox Map ════════════ */}
          <div
            className={`flex-1 h-full relative bg-[#F4F4F6] ${
              !isListOpen ? 'block' : mobileView === 'list' ? 'hidden lg:block' : 'block'
            }`}
          >
            {/* Google Maps Style Edge Toggle Tab (Closer / Opener) */}
            <button
              type="button"
              onClick={() => {
                const nextState = !isListOpen;
                setIsListOpen(nextState);
                if (nextState && mobileView === 'map') {
                  setMobileView('split');
                }
                setTimeout(() => mapRef.current?.resize(), 150);
              }}
              className="absolute left-0 top-1/2 -translate-y-1/2 z-30 w-[23px] h-[48px] bg-white hover:bg-[#F8F9FA] text-[#5F6368] hover:text-[#202124] border-y border-r border-[#DADCE0] rounded-r-[8px] shadow-[2px_1px_4px_rgba(0,0,0,0.18)] flex items-center justify-center transition-colors cursor-pointer group focus:outline-none"
              aria-label={isListOpen ? t('findParking.closeList', "Close list") : t('findParking.openList', "Open list")}
              title={isListOpen ? t('findParking.collapseSidePanel', "Collapse side panel") : t('findParking.expandSidePanel', "Expand side panel")}
            >
              {isListOpen ? (
                <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5] transition-transform group-hover:-translate-x-0.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.5] transition-transform group-hover:translate-x-0.5" />
              )}
            </button>
            {/* Guaranteed 100% computed pixel bounds container */}
            <div className="absolute inset-0 w-full h-full">
              {/* Availability Prediction Legend */}
              <div className="pointer-events-none absolute top-3 left-4 z-20 flex items-center gap-3 rounded-full bg-white/95 backdrop-blur-sm border border-[#E5E5E7] px-3 py-1.5 shadow-sm text-[11px] font-bold text-[#111215]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  {t('findParking.legendEasy', 'Easy')}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  {t('findParking.legendFilling', 'Filling')}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E01E42]" />
                  {t('findParking.legendBusy', 'Busy')}
                </span>
              </div>
              <Map
                ref={mapRef}
                latitude={viewport.latitude}
                longitude={viewport.longitude}
                zoom={viewport.zoom}
                onMove={(evt) => setViewport(evt.viewState)}
                mapboxAccessToken={MAPBOX_TOKEN}
                mapStyle="mapbox://styles/mapbox/streets-v11"
                style={{ width: '100%', height: '100%' }}
                onLoad={() => {
                  mapRef.current?.resize();
                }}
              >
                <NavigationControl position="top-right" />

                {/* User Current Location Marker */}
                {userLocation && (
                  <Marker
                    latitude={userLocation.lat}
                    longitude={userLocation.lng}
                    anchor="center"
                  >
                    <div className="relative flex items-center justify-center">
                      <span className="w-7 h-7 rounded-full bg-blue-500/25 animate-ping absolute" />
                      <div className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md z-10" />
                    </div>
                  </Marker>
                )}

                {/* Prediction-Color-Coded Map Markers */}
                {filteredSpaces.map((space) => {
                  const isSelected = selectedSpace?._id === space._id;
                  const priceInfo = getSpacePriceInfo(space, vehicleType);
                  const availCount = getAvailableVehicleSpotsCount(space, vehicleType);
                  const totalCount = Number(space.totalSpots ?? 0);
                  const demandLevel: 'Low' | 'Moderate' | 'High' =
                    space.intelligence?.demandLevel ||
                    (totalCount > 0
                      ? ((totalCount - availCount) / totalCount) * 100 >= 75
                        ? 'High'
                        : ((totalCount - availCount) / totalCount) * 100 >= 45
                        ? 'Moderate'
                        : 'Low'
                      : 'Low');
                  const isAiPin = Boolean(space.intelligence?.isAiRecommended);

                  const markerClasses = isSelected
                    ? demandLevel === 'High'
                      ? 'bg-[#E01E42] text-white border-white shadow-md shadow-[#E01E42]/30 ring-2 ring-[#E01E42]'
                      : demandLevel === 'Moderate'
                      ? 'bg-amber-500 text-white border-white shadow-md shadow-amber-500/30 ring-2 ring-amber-500'
                      : 'bg-emerald-600 text-white border-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-600'
                    : demandLevel === 'High'
                    ? 'bg-[#FFF2F4] text-[#E01E42] border-[#E01E42] hover:bg-[#E01E42] hover:text-white'
                    : demandLevel === 'Moderate'
                    ? 'bg-amber-50 text-amber-900 border-amber-500 hover:bg-amber-500 hover:text-white'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-600 hover:bg-emerald-600 hover:text-white';

                  const pBadgeClasses = isSelected
                    ? 'bg-white/20 text-white'
                    : demandLevel === 'High'
                    ? 'bg-[#E01E42] text-white'
                    : demandLevel === 'Moderate'
                    ? 'bg-amber-500 text-white'
                    : 'bg-emerald-600 text-white';

                  return (
                    <Marker
                      key={space._id}
                      latitude={space.location.coordinates[1]}
                      longitude={space.location.coordinates[0]}
                      anchor="bottom"
                      onClick={(e) => {
                        e.originalEvent.stopPropagation();
                        focusSpace(space);
                      }}
                    >
                      <div
                        className={`cursor-pointer transition-all duration-200 select-none ${
                          isSelected ? 'scale-115 z-40' : isAiPin ? 'z-30 hover:scale-110' : 'hover:scale-110 z-20'
                        }`}
                      >
                        <div
                          className={`px-2 py-1 rounded-full border-2 font-black text-[11px] shadow-sm flex items-center gap-1.5 transition-all ${markerClasses}`}
                        >
                          <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9.5px] font-black leading-none ${pBadgeClasses}`}>
                            P
                          </span>
                          <span>{priceInfo.amount > 0 ? `₹${priceInfo.amount}` : 'Spot'}</span>
                          {isAiPin && <Sparkles className="w-3 h-3 flex-shrink-0" />}
                        </div>
                      </div>
                    </Marker>
                  );
                })}

                {/* Modern Edge-to-Edge Hero Card Popup - Compact & Polished */}
                {selectedSpace && (
                  <Popup
                    latitude={selectedSpace.location.coordinates[1]}
                    longitude={selectedSpace.location.coordinates[0]}
                    anchor="bottom"
                    closeButton={false}
                    closeOnClick={false}
                    offset={14}
                    onClose={() => setSelectedSpace(null)}
                    className="z-50 modern-map-popup"
                    maxWidth="280px"
                  >
                    {(() => {
                      const popupPriceInfo = getSpacePriceInfo(selectedSpace, vehicleType);
                      const spacePhotos = getSpacePhotos(selectedSpace);
                      const activePhotoIndex = popupPhotoIndex % spacePhotos.length;
                      const activePhoto = spacePhotos[activePhotoIndex] || spacePhotos[0];

                      return (
                        <div className="w-[240px] sm:w-[260px] bg-white dark:bg-slate-900 rounded-[18px] shadow-2xl overflow-hidden border border-black/10 dark:border-slate-800 flex flex-col text-[#111215] dark:text-white animate-in fade-in zoom-in-95 duration-150">
                          {/* Edge-to-Edge Hero Image Container - Click to view full size */}
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              setFullPhotoModalIndex(activePhotoIndex);
                              setIsFullPhotoModalOpen(true);
                            }}
                            className="relative w-full h-24 sm:h-28 overflow-hidden bg-slate-100 dark:bg-slate-800 group cursor-pointer select-none"
                            title={t('findParking.clickFullPhoto', 'Click to view full size photo')}
                          >
                            {activePhoto ? (
                              <img
                                src={activePhoto}
                                alt={getSpaceTitle(selectedSpace)}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full bg-[#FFF2F4] dark:bg-rose-950/30 flex flex-col items-center justify-center text-[#E01E42]">
                                {vehicleType === 'bike' ? (
                                  <Bike className="w-8 h-8 stroke-[2]" />
                                ) : vehicleType === 'heavy' ? (
                                  <Truck className="w-8 h-8 stroke-[2]" />
                                ) : (
                                  <Car className="w-8 h-8 stroke-[2]" />
                                )}
                                <span className="text-[10px] font-black uppercase tracking-wider mt-0.5 text-[#E01E42]">
                                  {selectedSpace.parkingType === 'home'
                                    ? t('findParking.homeParking', 'Home Parking')
                                    : vehicleType === 'bike'
                                    ? t('findParking.bikeParkingSpot', 'Bike Parking Spot')
                                    : vehicleType === 'heavy'
                                    ? t('findParking.heavyParkingSpot', 'Heavy Vehicle Spot')
                                    : t('findParking.carParkingSpot', 'Car Parking Spot')}
                                </span>
                              </div>
                            )}

                            {/* Top Left: Full Size Photo Badge Option */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFullPhotoModalIndex(activePhotoIndex);
                                setIsFullPhotoModalOpen(true);
                              }}
                              className="absolute top-2 left-2 px-1.5 py-0.5 rounded-full bg-black/60 hover:bg-black/80 text-white text-[9.5px] font-bold backdrop-blur-md flex items-center gap-1 shadow-sm transition-all cursor-pointer z-20 hover:scale-105 active:scale-95 border border-white/15"
                              title={t('findParking.viewFullPhoto', 'View full size photo')}
                              aria-label={t('findParking.viewFullPhoto', 'View full size photo')}
                            >
                              <Maximize2 className="w-2.5 h-2.5 stroke-[2.5]" />
                              <span>{activePhotoIndex + 1}/{spacePhotos.length}</span>
                            </button>

                            {/* Floating Circular Close Button (Top Right) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSpace(null);
                              }}
                              className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-md flex items-center justify-center shadow-md transition-all cursor-pointer z-20 hover:scale-110 active:scale-95 border border-white/15"
                              aria-label={t('findParking.close', 'Close')}
                            >
                              <X className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>

                            {/* Previous / Next Image Navigation Arrows */}
                            {spacePhotos.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPopupPhotoIndex((prev) => (prev > 0 ? prev - 1 : spacePhotos.length - 1));
                                  }}
                                  className="absolute left-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white dark:hover:bg-slate-900 text-[#111215] dark:text-white shadow-md flex items-center justify-center backdrop-blur-md transition-all cursor-pointer z-20 hover:scale-110 active:scale-95 border border-black/10 dark:border-white/10"
                                  aria-label={t('findParking.prevImage', 'Previous image')}
                                  title={t('findParking.prevImage', 'Previous image')}
                                >
                                  <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5]" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPopupPhotoIndex((prev) => (prev < spacePhotos.length - 1 ? prev + 1 : 0));
                                  }}
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-white dark:hover:bg-slate-900 text-[#111215] dark:text-white shadow-md flex items-center justify-center backdrop-blur-md transition-all cursor-pointer z-20 hover:scale-110 active:scale-95 border border-black/10 dark:border-white/10"
                                  aria-label={t('findParking.nextImage', 'Next image')}
                                  title={t('findParking.nextImage', 'Next image')}
                                >
                                  <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                                </button>
                              </>
                            )}

                            {/* Carousel Pagination Dots (Bottom Center) */}
                            {spacePhotos.length > 1 && (
                              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 z-20 bg-black/40 px-1.5 py-0.5 rounded-full backdrop-blur-xs">
                                {spacePhotos.slice(0, 6).map((_, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPopupPhotoIndex(idx);
                                    }}
                                    className={`transition-all rounded-full cursor-pointer ${
                                      idx === activePhotoIndex
                                        ? 'w-2.5 h-1.5 bg-white shadow-xs'
                                        : 'w-1.5 h-1.5 bg-white/60 hover:bg-white'
                                    }`}
                                    aria-label={t('findParking.photoNumber', { current: idx + 1, defaultValue: `Photo ${idx + 1}` })}
                                    title={t('findParking.photoNumber', { current: idx + 1, defaultValue: `Photo ${idx + 1}` })}
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Card Body (Below Hero Image) */}
                          <div className="px-3.5 pt-2 pb-2.5 bg-white dark:bg-slate-900 text-center flex flex-col items-center">
                            <div className="flex items-center justify-center gap-1 w-full">
                              <h4 className="text-[13px] sm:text-[14px] font-black text-[#111215] dark:text-white tracking-tight leading-snug truncate">
                                {getSpaceTitle(selectedSpace)}
                              </h4>
                              <span title={t('findParking.verified', 'Verified')} aria-label={t('findParking.verified', 'Verified')} className="inline-flex shrink-0">
                                <BadgeCheck className="w-3.5 h-3.5 text-[#16A34A] stroke-[2.4]" />
                              </span>
                            </div>

                            {/* Rating */}
                            <div className="flex items-center justify-center gap-1 mt-0.5">
                              <div className="flex items-center gap-0.5">
                                <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                                <span className="text-[11.5px] font-black text-[#111215] dark:text-white">
                                  {typeof selectedSpace.rating === 'number' && selectedSpace.rating > 0
                                    ? selectedSpace.rating.toFixed(1)
                                    : '5.0'}
                                </span>
                              </div>
                              <span className="text-[10.5px] font-medium text-[#8A8F98] dark:text-slate-400">
                                ({t('findParking.reviews', {
                                  count: Array.isArray(selectedSpace.reviews) && selectedSpace.reviews.length > 0 ? selectedSpace.reviews.length : 24,
                                  defaultValue: `${Array.isArray(selectedSpace.reviews) && selectedSpace.reviews.length > 0 ? selectedSpace.reviews.length : 24} reviews`,
                                })})
                              </span>
                            </div>

                            {/* Pricing & CTA Bottom Bar */}
                            <div className="w-full mt-2 pt-1.5 border-t border-[#F0F0F2] dark:border-slate-800 flex items-center justify-between">
                              <div className="text-left">
                                <span className="text-[8px] font-bold text-[#8A8F98] dark:text-slate-400 uppercase tracking-wider block leading-none">
                                  {t('findParking.rate', 'RATE')}
                                </span>
                                <span className="text-[12px] font-black text-[#111215] dark:text-white leading-tight mt-0.5 block">
                                  {popupPriceInfo.amount > 0 ? `₹${popupPriceInfo.amount} ${formatPriceUnit(popupPriceInfo, t)}` : t('findParking.freeRate', 'Free')}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/parking-details/${selectedSpace._id}`);
                                }}
                                className="h-7 px-3 rounded-[8px] bg-[#E01E42] hover:bg-[#c91839] text-white text-[11px] font-black flex items-center gap-1 shadow-xs hover:shadow-md transition-all cursor-pointer active:scale-95"
                              >
                                <span>{t('findParking.book', 'Book')}</span>
                                <ArrowRight className="w-3 h-3 stroke-[2.5]" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </Popup>
                )}
              </Map>
            </div>
          </div>
        </div>

        {/* Full-Size Photo Lightbox / Modal */}
        {isFullPhotoModalOpen && selectedSpace && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('findParking.photoViewer', 'Full size photo viewer')}
            className="fixed inset-0 z-[10000] bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-6 animate-in fade-in duration-200"
            onClick={() => setIsFullPhotoModalOpen(false)}
          >
            {/* Top Bar */}
            <div
              className="w-full max-w-5xl mx-auto flex items-center justify-between text-white z-10 px-2 py-2"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <h3 className="text-sm sm:text-base font-black truncate text-white">
                  {getSpaceTitle(selectedSpace)}
                </h3>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/15 text-white/90 shrink-0">
                  {(fullPhotoModalIndex % getSpacePhotos(selectedSpace).length) + 1} / {getSpacePhotos(selectedSpace).length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFullPhotoModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-all cursor-pointer"
                  aria-label={t('findParking.close', 'Close')}
                  title={t('findParking.closeEsc', 'Close (Esc)')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Center: Image Stage with Navigation Arrows */}
            <div
              className="relative flex-1 w-full max-w-5xl mx-auto flex items-center justify-center my-auto min-h-0 px-2"
              onClick={(e) => e.stopPropagation()}
            >
              {getSpacePhotos(selectedSpace).length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setFullPhotoModalIndex((prev) =>
                      prev > 0 ? prev - 1 : getSpacePhotos(selectedSpace).length - 1
                    )
                  }
                  className="absolute left-2 sm:left-4 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/20 hover:bg-white/35 active:scale-90 text-white backdrop-blur-md flex items-center justify-center transition-all cursor-pointer shadow-xl border border-white/20"
                  aria-label={t('findParking.prevImage', 'Previous photo')}
                  title={t('findParking.prevArrow', 'Previous (Left arrow)')}
                >
                  <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
                </button>
              )}

              <img
                src={getSpacePhotos(selectedSpace)[fullPhotoModalIndex % getSpacePhotos(selectedSpace).length]}
                alt={`${getSpaceTitle(selectedSpace)} photo ${fullPhotoModalIndex + 1}`}
                className="max-h-[72vh] sm:max-h-[76vh] max-w-full object-contain rounded-2xl shadow-2xl select-none transition-all duration-200"
              />

              {getSpacePhotos(selectedSpace).length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setFullPhotoModalIndex((prev) =>
                      prev < getSpacePhotos(selectedSpace).length - 1 ? prev + 1 : 0
                    )
                  }
                  className="absolute right-2 sm:right-4 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/20 hover:bg-white/35 active:scale-90 text-white backdrop-blur-md flex items-center justify-center transition-all cursor-pointer shadow-xl border border-white/20"
                  aria-label={t('findParking.nextImage', 'Next photo')}
                  title={t('findParking.nextArrow', 'Next (Right arrow)')}
                >
                  <ChevronRight className="w-6 h-6 stroke-[2.5]" />
                </button>
              )}
            </div>

            {/* Bottom Bar: Dots and Thumbnails */}
            <div
              className="w-full max-w-2xl mx-auto flex flex-col items-center gap-2 z-10 px-2 py-2"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Pagination Dots */}
              {getSpacePhotos(selectedSpace).length > 1 && (
                <div className="flex items-center gap-2 py-1 px-3 rounded-full bg-white/10 backdrop-blur-md">
                  {getSpacePhotos(selectedSpace).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setFullPhotoModalIndex(idx)}
                      className={`transition-all rounded-full cursor-pointer ${
                        idx === fullPhotoModalIndex % getSpacePhotos(selectedSpace).length
                          ? 'w-5 h-2 bg-white scale-110 shadow-sm'
                          : 'w-2 h-2 bg-white/40 hover:bg-white/80'
                      }`}
                      aria-label={`Go to photo ${idx + 1}`}
                      title={`Photo ${idx + 1}`}
                    />
                  ))}
                </div>
              )}

              {/* Thumbnail Strip */}
              {getSpacePhotos(selectedSpace).length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto max-w-full px-2 py-1 no-scrollbar">
                  {getSpacePhotos(selectedSpace).map((photo, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setFullPhotoModalIndex(idx)}
                      className={`relative shrink-0 w-12 h-9 sm:w-14 sm:h-10 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        idx === fullPhotoModalIndex % getSpacePhotos(selectedSpace).length
                          ? 'border-white scale-105 shadow-md'
                          : 'border-transparent opacity-50 hover:opacity-100'
                      }`}
                    >
                      <img src={photo} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
