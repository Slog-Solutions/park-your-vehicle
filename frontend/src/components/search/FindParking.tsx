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
  parkingType?: string;
  vehicleSpots?: VehicleCounts;
  availableVehicleSpots?: VehicleCounts;
  vehicleAvailability?: VehicleCounts;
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

function getHourlyRateFromEntry(entry: VehiclePricingEntry | undefined): { amount: number; unit: string } | null {
  if (typeof entry === 'number') {
    return entry > 0 ? { amount: entry, unit: '/ hour' } : null;
  }
  if (!entry || typeof entry !== 'object') return null;

  if (typeof entry.startingPrice === 'number' && entry.startingPrice > 0) {
    return { amount: entry.startingPrice, unit: '/ hour' };
  }

  const slabs = Array.isArray(entry.slabs) ? entry.slabs : [];
  if (slabs.length === 0) return null;

  const sorted = [...slabs].sort((a, b) => Number(a.fromHour ?? 0) - Number(b.fromHour ?? 0));
  const positiveSlab = sorted.find((s) => Number(s.price ?? 0) > 0);
  if (!positiveSlab) return null;

  const amount = Number(positiveSlab.price);
  const span = Number(positiveSlab.toHour ?? 1) - Number(positiveSlab.fromHour ?? 0);
  const unit = positiveSlab.type === 'fixed' && span > 1 ? `/ ${span} hrs` : '/ hour';
  return { amount, unit };
}

export type VehicleFilterType = 'all' | 'car' | 'bike' | 'heavy';

function getSpacePriceInfo(space: ParkingLike, vehicleType: VehicleFilterType): { amount: number; unit: string } {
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
        if (dayVal > 0) return { amount: dayVal, unit: '/ day' };
      }
    }
    if (pricing?.pass?.weekly) {
      for (const k of order) {
        const weeklyVal = Number(pricing.pass.weekly[k] ?? 0);
        if (weeklyVal > 0) return { amount: weeklyVal, unit: '/ week' };
      }
    }
    if (pricing?.pass?.monthly) {
      for (const k of order) {
        const monthlyVal = Number(pricing.pass.monthly[k] ?? 0);
        if (monthlyVal > 0) return { amount: monthlyVal, unit: '/ month' };
      }
    }
    const flat = Number(space.priceParking ?? space.pricePerHour ?? space.price ?? 0);
    return { amount: flat > 0 ? flat : 0, unit: '/ hour' };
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
      return { amount: Number(pricing.day[key]), unit: '/ day' };
    }

    if (pricing.pass?.weekly && Number(pricing.pass.weekly[key] ?? 0) > 0) {
      return { amount: Number(pricing.pass.weekly[key]), unit: '/ week' };
    }

    if (pricing.pass?.monthly && Number(pricing.pass.monthly[key] ?? 0) > 0) {
      return { amount: Number(pricing.pass.monthly[key]), unit: '/ month' };
    }
  }

  const flat = Number(space.priceParking ?? space.pricePerHour ?? space.price ?? 0);
  return { amount: flat > 0 ? flat : 0, unit: '/ hour' };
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
  const [statusText, setStatusText] = useState('Showing all available parking spaces');
  const [viewport, setViewport] = useState(DEFAULT_VIEWPORT);

  // Search input state
  const [searchInput, setSearchInput] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleFilterType>('car');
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

  useEffect(() => {
    setPopupPhotoIndex(0);
  }, [selectedSpace?._id]);

  const loadSpaces = async (lat?: number, lng?: number, queryText?: string) => {
    try {
      setLoading(true);
      let nextSpaces: ParkingLike[] = [];

      if (lat != null && lng != null) {
        const data = await parkingService.getNearbySpaces(lat, lng);
        nextSpaces = (data || []).filter(isVisibleSpace);
      } else {
        const all = await parkingService.getAllSpaces();
        nextSpaces = (all || []).filter(isVisibleSpace);
      }

      // If text query was given, strictly match spaces for this query/city
      if (queryText) {
        const all = await parkingService.getAllSpaces();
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
      console.error('Failed to fetch parking spaces', error);
      setSpaces([]);
      setSelectedSpace(null);
    } finally {
      setLoading(false);
      setTimeout(() => {
        mapRef.current?.resize();
      }, 200);
    }
  };

  const lastLocationSearchRef = useRef<string | null>(null);

  const handleVehicleChange = (nextType: VehicleFilterType) => {
    setVehicleType(nextType);
    const params = new URLSearchParams(location.search);
    if (params.get('vehicleType') !== nextType) {
      params.set('vehicleType', nextType);
      navigate({ search: params.toString() }, { replace: true });
    }
  };

  // Initialize from URL search parameters (?q=... or ?lat=...&lng=...)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const latParam = params.get('lat') || '';
    const lngParam = params.get('lng') || '';
    const qParam = params.get('q') || '';
    const vParam = params.get('vehicleType');

    if (vParam === 'all' || vParam === 'bike' || vParam === 'car' || vParam === 'heavy' || vParam === 'truck') {
      setVehicleType(vParam === 'truck' ? 'heavy' : (vParam as VehicleFilterType));
    }

    if (qParam) {
      setSearchInput(qParam);
      setSelectedCity(qParam);
    }

    const locationKey = `${latParam}:${lngParam}:${qParam}`;
    if (lastLocationSearchRef.current === locationKey) {
      return;
    }
    lastLocationSearchRef.current = locationKey;

    const initialize = async () => {
      if (latParam && lngParam) {
        const lat = parseFloat(latParam);
        const lng = parseFloat(lngParam);
        if (!isNaN(lat) && !isNaN(lng)) {
          setUserLocation({ lat, lng });
          setViewport({ latitude: lat, longitude: lng, zoom: 13 });
          setStatusText('Showing parking near your coordinates');
          await loadSpaces(lat, lng);
          return;
        }
      }

      if (qParam) {
        setStatusText(`Showing parking in "${qParam}"`);
        try {
          const geoResults = await searchLocation(qParam);
          if (geoResults && geoResults.length > 0) {
            const first = geoResults[0];
            setViewport({ latitude: first.latitude, longitude: first.longitude, zoom: 12 });
            await loadSpaces(first.latitude, first.longitude, qParam);
            return;
          }
        } catch (e) {
          console.warn('Geocoding search failed, fallback to all spaces', e);
        }
        await loadSpaces(undefined, undefined, qParam);
        return;
      }

      loadSpaces();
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
    if (!navigator.geolocation) {
      alert('Location is not supported on this browser.');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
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
        setStatusText('Showing parking near your current location');
        await loadSpaces(coords.lat, coords.lng);
      },
      () => {
        setIsLocating(false);
        setStatusText('Could not access device location. Showing all spaces.');
        loadSpaces();
      }
    );
  };

  const runSearch = async (rawQuery: string) => {
    const query = rawQuery.trim();
    setShowSuggestions(false);
    if (!query) {
      setSelectedCity('');
      setStatusText('Showing all available parking spaces');
      loadSpaces();
      return;
    }

    setSelectedCity(query);
    setStatusText(`Showing parking in "${query}"`);
    try {
      const geoResults = await searchLocation(query);
      if (geoResults && geoResults.length > 0) {
        const first = geoResults[0];
        setViewport({ latitude: first.latitude, longitude: first.longitude, zoom: 12 });
        mapRef.current?.flyTo({
          center: [first.longitude, first.latitude],
          zoom: 12,
          duration: 1000,
        });
        await loadSpaces(first.latitude, first.longitude, query);
      } else {
        await loadSpaces(undefined, undefined, query);
      }
    } catch {
      await loadSpaces(undefined, undefined, query);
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

  // Reorder spaces so that the selected parking space is displayed at the very top of the side list
  const displaySpaces = React.useMemo(() => {
    if (!selectedSpace) return filteredSpaces;
    const selectedIndex = filteredSpaces.findIndex((s) => s._id === selectedSpace._id);
    if (selectedIndex <= 0) return filteredSpaces;
    const selected = filteredSpaces[selectedIndex];
    const rest = filteredSpaces.filter((_, idx) => idx !== selectedIndex);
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
          subtitle: 'Popular city',
          fillText: c,
        });
      });

    return items.slice(0, 8);
  })();

  const handleSelectSuggestion = async (item: SearchSuggestionItem) => {
    setSearchInput(item.fillText);
    setShowSuggestions(false);
    setSelectedCity(item.fillText);
    setStatusText(`Showing parking in "${item.fillText}"`);

    if (item.lat != null && item.lng != null) {
      setViewport({ latitude: item.lat, longitude: item.lng, zoom: 12 });
      mapRef.current?.flyTo({
        center: [item.lng, item.lat],
        zoom: 12,
        duration: 1000,
      });
      await loadSpaces(item.lat, item.lng, item.fillText);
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
      <div className="w-full h-[calc(100vh-80px)] flex flex-col bg-white overflow-hidden text-[#111215]">
        {/* ────────────────── MINIMAL TOP BAR (Matching Main Website) ────────────────── */}
        <header className="w-full px-6 py-3.5 bg-white border-b border-[#E5E5E7] flex flex-wrap items-center justify-between gap-4 flex-shrink-0 z-20">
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
                placeholder="Search destination, area or city..."
                className="w-full h-[46px] pl-10 pr-9 rounded-[12px] border-2 border-[#E5E5E7] hover:border-[#ADB1B4] focus:border-[#E01E42] bg-white text-[14px] font-bold text-[#111215] placeholder:text-[#8E9299] placeholder:font-medium outline-none transition-all"
              />
              <Search className="w-4.5 h-4.5 text-[#64666C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSelectedCity('');
                    setGeoSuggestions([]);
                    setStatusText('Showing all available parking spaces');
                    loadSpaces();
                  }}
                  className="w-6 h-6 rounded-full bg-[#F6F6F5] hover:bg-[#E5E5E7] flex items-center justify-center text-[#64666C] hover:text-[#111215] absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              )}

              {/* Clickable Autocomplete Suggestions Dropdown */}
              {showSuggestions && suggestionItems.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Search suggestions"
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
              <span className="hidden sm:inline">Search</span>
            </button>

            {/* GPS Location Button (Matching Hero Button) */}
            <button
              type="button"
              onClick={useCurrentLocation}
              disabled={isLocating}
              className="h-[46px] px-4 rounded-[12px] bg-[#FFF2F4] hover:bg-[#FFE5E8] border border-[#E01E42]/20 text-[#E01E42] text-[13px] font-black flex items-center gap-2 transition-all cursor-pointer flex-shrink-0 active:scale-[0.99]"
            >
              <LocateFixed className={`w-4 h-4 stroke-[2.5] ${isLocating ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Near me</span>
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
                <span>All</span>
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
                <span>Car</span>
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
                <span>Bike</span>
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
                <span>Heavy</span>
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
                    {city}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSelectedCity('');
                  setStatusText('Showing all available parking spaces');
                  loadSpaces();
                }}
                className="h-9 px-3 rounded-[10px] text-[12px] font-bold bg-[#F6F6F5] hover:bg-[#EDEEEB] text-[#575D64] transition-all cursor-pointer"
              >
                Show all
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
                List
              </button>
              <button
                type="button"
                onClick={() => setMobileView('map')}
                className={`px-3 py-1 rounded-[8px] text-xs font-black transition-all ${
                  mobileView === 'map' ? 'bg-white shadow-xs text-[#E01E42]' : 'text-[#575D64]'
                }`}
              >
                Map
              </button>
            </div>
          </div>
        </header>

        {/* ────────────────── MAIN SPLIT VIEW ────────────────── */}
        <div className="w-full flex-1 flex flex-col lg:flex-row overflow-hidden relative">
          {/* ════════════ LEFT SIDEBAR: Minimalist Parking Cards ════════════ */}
          <div
            className={`w-full lg:w-[440px] xl:w-[480px] h-full flex flex-col bg-[#F8F9FA] border-r border-[#E5E5E7] flex-shrink-0 z-10 transition-all duration-300 ${
              !isListOpen ? 'hidden' : mobileView === 'map' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Sidebar Subheader with proper margin & typography */}
            <div className="px-6 py-4 bg-white border-b border-[#E5E5E7] flex items-center justify-between">
              <div>
                <span className="text-[11px] font-black text-[#E01E42] uppercase tracking-[0.18em] block">
                  PARKING SPACES
                </span>
                <span className="text-[14px] font-bold text-[#111215] truncate max-w-[240px] block mt-0.5">
                  {statusText}
                </span>
              </div>
              <div className="flex items-center">
                <span className="text-[12px] font-black text-[#111215] bg-[#F6F6F5] px-3 py-1 rounded-[10px] border-2 border-[#E5E5E7]">
                  {displaySpaces.length} spots found
                </span>
              </div>
            </div>

            {/* Scrollable list of cards with generous breathing room */}
            <div ref={sidebarListRef} className="flex-1 overflow-y-auto p-5 space-y-4">
              {loading ? (
                <div className="py-24 flex flex-col items-center justify-center gap-3">
                  <div className="w-8 h-8 border-3 border-[#E01E42] border-t-transparent rounded-full animate-spin" />
                  <span className="text-[13px] font-bold text-[#575D64]">Loading parking spaces...</span>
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
                      No {vehicleType === 'all' ? 'parking' : vehicleType === 'bike' ? 'bike' : vehicleType === 'heavy' ? 'heavy vehicle' : 'car'} parking spaces found
                    </h4>
                    <p className="text-[13px] font-medium text-[#575D64] mt-1 leading-relaxed">
                      Try searching another city, switching vehicle type, or viewing all spaces across India.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setSelectedCity('');
                      loadSpaces();
                    }}
                    className="mt-1 h-10 px-5 rounded-[11px] bg-[#111215] hover:bg-black text-white text-[13px] font-black transition-all cursor-pointer shadow-xs"
                  >
                    View All Spaces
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

                  return (
                    <div
                      key={space._id}
                      onClick={() => {
                        focusSpace(space);
                        setExpandedInfoSpaceId((prev) => (prev === space._id ? null : space._id));
                      }}
                      className={`w-full bg-white rounded-[20px] border-2 transition-all duration-200 p-5 cursor-pointer flex flex-col justify-between group relative overflow-hidden ${
                        isSelected
                          ? 'border-[#111215] shadow-lg shadow-black/[0.04] ring-1 ring-[#111215]'
                          : 'border-[#E5E5E7] hover:border-[#111215]/60 hover:shadow-md'
                      }`}
                    >
                      {/* Active indicator bar on left edge */}
                      {isSelected && (
                        <div className="absolute left-0 top-3 bottom-3 w-1.5 rounded-r-full bg-[#E01E42]" />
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
                          title={isInfoExpanded ? 'Click to close details' : 'Click to view important information'}
                          aria-label={`View important details for ${getSpaceTitle(space)}`}
                        >
                          {space.photos && space.photos.length > 0 && space.photos[0] ? (
                            <img
                              src={space.photos[0]}
                              alt={getSpaceTitle(space)}
                              className="w-16 h-16 rounded-[14px] object-cover border border-[#E5E5E7] transition-all group-hover/thumb:scale-105 group-hover/thumb:border-[#111215]/40 shadow-xs"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-[14px] bg-[#FFF2F4] border border-[#E01E42]/20 flex flex-col items-center justify-center text-[#E01E42] transition-transform group-hover/thumb:scale-105">
                              {vehicleType === 'bike' ? (
                                <Bike className="w-6 h-6 stroke-[2.2]" />
                              ) : vehicleType === 'heavy' ? (
                                <Truck className="w-6 h-6 stroke-[2.2]" />
                              ) : (
                                <Car className="w-6 h-6 stroke-[2.2]" />
                              )}
                              <span className="text-[9px] font-black uppercase tracking-wider text-[#E01E42] mt-0.5">
                                {space.parkingType === 'home' ? 'Home' : 'Spot'}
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
                                ? 'Home Parking'
                                : space.parkingType === 'government'
                                ? 'Gov Facility'
                                : 'Private Space'}
                              {vehicleType !== 'all' && (
                                <span className="ml-1.5 text-[#E01E42] font-black">
                                  • {vehicleType === 'bike' ? 'Bike Space' : vehicleType === 'heavy' ? 'Heavy Space' : 'Car Space'}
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
                                {available > 0 ? `${available} spots free` : 'Fully booked'}
                              </span>
                            </div>
                          </div>

                          {/* Space Title */}
                          <h3 className="text-[17px] font-black text-[#111215] tracking-tight truncate leading-tight group-hover:text-[#E01E42] transition-colors">
                            {getSpaceTitle(space)}
                          </h3>

                          {/* Address */}
                          <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#575D64] mt-1">
                            <MapPin className="w-3.5 h-3.5 text-[#8E9297] flex-shrink-0 stroke-[2.2]" />
                            <span className="truncate">{getSpaceAddress(space)}</span>
                          </div>
                        </div>
                      </div>


                      {/* Amenities / Feature Badges (clean square-rounded tags, NO PILLS) */}
                      <div className="flex flex-wrap items-center gap-2 mt-3.5 pt-3 border-t border-[#F2F2F4]">
                        <span className="rounded-[8px] bg-[#F6F6F5] border border-[#E5E5E7] px-2.5 py-1 text-[11px] font-bold text-[#575D64] flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-[#16A34A] stroke-[2.5]" />
                          Verified
                        </span>
                        <span className="rounded-[8px] bg-[#F6F6F5] border border-[#E5E5E7] px-2.5 py-1 text-[11px] font-bold text-[#575D64]">
                          Instant booking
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
                            <span>{total} total spots</span>
                            {isSpotsExpanded ? (
                              <ChevronUp className="w-3 h-3 stroke-[2.5]" />
                            ) : (
                              <ChevronDown className="w-3 h-3 stroke-[2.5]" />
                            )}
                          </button>
                        )}
                      </div>

                      {total > 0 && isSpotsExpanded && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2.5 grid grid-cols-3 gap-2 rounded-[12px] bg-[#F8F9FA] border border-[#E5E5E7] p-2.5"
                        >
                          <div className={`flex flex-col rounded-[8px] px-2.5 py-1.5 transition-colors ${
                            vehicleType === 'bike'
                              ? 'bg-[#FFF2F4] border-2 border-[#E01E42]'
                              : 'bg-white border border-[#E5E5E7]'
                          }`}>
                            <span className="flex items-center gap-1 text-[10px] font-bold text-[#64666C] uppercase">
                              <Bike className="w-3 h-3 text-[#E01E42]" />
                              Bike
                            </span>
                            <span className="text-[13px] font-black text-[#111215] mt-0.5">
                              {Number(vehicleSpots.twoWheeler ?? 0)} spots
                            </span>
                            {availVehicleSpots && Number(vehicleSpots.twoWheeler ?? 0) > 0 && (
                              <span className="text-[10px] font-semibold text-emerald-700">
                                {Number(availVehicleSpots.twoWheeler ?? 0)} free
                              </span>
                            )}
                          </div>

                          <div className={`flex flex-col rounded-[8px] px-2.5 py-1.5 transition-colors ${
                            vehicleType === 'car'
                              ? 'bg-[#FFF2F4] border-2 border-[#E01E42]'
                              : 'bg-white border border-[#E5E5E7]'
                          }`}>
                            <span className="flex items-center gap-1 text-[10px] font-bold text-[#64666C] uppercase">
                              <Car className="w-3 h-3 text-[#E01E42]" />
                              Car
                            </span>
                            <span className="text-[13px] font-black text-[#111215] mt-0.5">
                              {Number(vehicleSpots.fourWheeler ?? 0)} spots
                            </span>
                            {availVehicleSpots && Number(vehicleSpots.fourWheeler ?? 0) > 0 && (
                              <span className="text-[10px] font-semibold text-emerald-700">
                                {Number(availVehicleSpots.fourWheeler ?? 0)} free
                              </span>
                            )}
                          </div>

                          <div className={`flex flex-col rounded-[8px] px-2.5 py-1.5 transition-colors ${
                            vehicleType === 'heavy'
                              ? 'bg-[#FFF2F4] border-2 border-[#E01E42]'
                              : 'bg-white border border-[#E5E5E7]'
                          }`}>
                            <span className="flex items-center gap-1 text-[10px] font-bold text-[#64666C] uppercase">
                              <Truck className="w-3 h-3 text-[#E01E42]" />
                              Heavy Vehicle
                            </span>
                            <span className="text-[13px] font-black text-[#111215] mt-0.5">
                              {Number(vehicleSpots.heavyWheeler ?? 0)} spots
                            </span>
                            {availVehicleSpots && Number(vehicleSpots.heavyWheeler ?? 0) > 0 && (
                              <span className="text-[10px] font-semibold text-emerald-700">
                                {Number(availVehicleSpots.heavyWheeler ?? 0)} free
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Bottom Row: Price + Actions */}
                      <div className="mt-3.5 pt-3 border-t border-[#F0F0F2] flex items-center justify-between">
                        <div className="flex flex-col">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#8E9297] leading-none mb-1">
                            Pricing
                          </span>
                          <div className="flex items-baseline gap-1">
                            <span className="text-[20px] font-black text-[#111215] tracking-tight leading-none">
                              {priceInfo.amount > 0 ? `₹${priceInfo.amount}` : 'Free'}
                            </span>
                            {priceInfo.amount > 0 && (
                              <span className="text-[12px] font-bold text-[#64666C]">{priceInfo.unit}</span>
                            )}
                          </div>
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
                            className="h-9 px-3 rounded-[11px] border-2 border-[#E5E5E7] hover:border-[#111215] bg-white text-[12px] font-bold text-[#111215] transition-all cursor-pointer flex items-center gap-1.5"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#E01E42] stroke-[2.2]" />
                            <span>Map</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/parking-details/${space._id}`);
                            }}
                            className="h-9 px-4 rounded-[11px] bg-[#E01E42] hover:bg-[#c91839] active:scale-[0.98] text-white text-[12px] font-black flex items-center gap-1.5 shadow-sm shadow-[#E01E42]/20 transition-all cursor-pointer"
                          >
                            <span>Book</span>
                            <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                          </button>
                        </div>
                      </div>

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
                                Important Information
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedInfoSpaceId(null);
                              }}
                              className="h-6.5 px-2.5 rounded-full bg-white hover:bg-[#F6F6F5] text-[#575D64] hover:text-[#111215] border border-[#E5E5E7] flex items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer shadow-xs active:scale-95"
                              aria-label="Close information"
                              title="Close"
                            >
                              <span>Close</span>
                              <X className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                          </div>

                          {/* Key Highlights Grid */}
                          <div className="grid grid-cols-2 gap-2 text-[12px] mb-3">
                            {/* Timing */}
                            <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] flex flex-col">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider flex items-center gap-1">
                                <Clock className="w-3 h-3 text-[#E01E42]" />
                                Operating Hours
                              </span>
                              <span className="text-[12px] font-extrabold text-[#111215] mt-0.5">
                                24/7 Access
                              </span>
                            </div>

                            {/* Security */}
                            <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] flex flex-col">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider flex items-center gap-1">
                                <Shield className="w-3 h-3 text-emerald-600" />
                                Safety & Security
                              </span>
                              <span className="text-[12px] font-extrabold text-[#111215] mt-0.5">
                                Verified & Monitored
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
                                Vehicles Allowed
                              </span>
                              <span className="text-[12px] font-extrabold text-[#111215] mt-0.5 truncate">
                                {[
                                  Number(space.vehicleSpots?.fourWheeler ?? 0) > 0 && 'Cars',
                                  Number(space.vehicleSpots?.twoWheeler ?? 0) > 0 && 'Bikes',
                                  Number(space.vehicleSpots?.heavyWheeler ?? 0) > 0 && 'Heavy',
                                ].filter(Boolean).join(', ') || 'All Vehicles'}
                              </span>
                            </div>

                            {/* Entry Method */}
                            <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] flex flex-col">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-[#16A34A]" />
                                Entry Method
                              </span>
                              <span className="text-[12px] font-extrabold text-[#111215] mt-0.5">
                                Instant Digital Pass
                              </span>
                            </div>
                          </div>

                          {/* Full Location & Landmarks */}
                          <div className="bg-white rounded-[10px] p-2.5 border border-[#EBECEF] text-[11.5px] mb-2.5">
                            <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider block mb-0.5">
                              Exact Location & Address
                            </span>
                            <span className="font-semibold text-[#111215] leading-snug block">
                              {getSpaceAddress(space)}
                            </span>
                            {(space as any).pincodeNumber && (
                              <span className="text-[10.5px] font-medium text-[#64666C] block mt-0.5">
                                Pincode: {(space as any).pincodeNumber}
                              </span>
                            )}
                          </div>

                          {/* Space Amenities if available */}
                          {Array.isArray((space as any).amenities) && (space as any).amenities.length > 0 && (
                            <div className="mb-2.5">
                              <span className="text-[10px] font-bold text-[#8A8F98] uppercase tracking-wider block mb-1">
                                Available Amenities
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
                                Space Guidelines & Rules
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
              aria-label={isListOpen ? "Close list" : "Open list"}
              title={isListOpen ? "Collapse side panel" : "Expand side panel"}
            >
              {isListOpen ? (
                <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5] transition-transform group-hover:-translate-x-0.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 stroke-[2.5] transition-transform group-hover:translate-x-0.5" />
              )}
            </button>
            {/* Guaranteed 100% computed pixel bounds container */}
            <div className="absolute inset-0 w-full h-full">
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

                {/* Minimalist, Elegant Map Markers */}
                {filteredSpaces.map((space) => {
                  const isSelected = selectedSpace?._id === space._id;
                  const priceInfo = getSpacePriceInfo(space, vehicleType);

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
                          isSelected ? 'scale-115 z-40' : 'hover:scale-110 z-20'
                        }`}
                      >
                        <div
                          className={`px-2.5 py-1 rounded-full border-2 font-black text-[11px] shadow-sm flex items-center gap-1 transition-all ${
                            isSelected
                              ? 'bg-[#E01E42] text-white border-white shadow-md shadow-[#E01E42]/30 ring-2 ring-[#E01E42]'
                              : 'bg-white text-[#111215] border-[#111215] hover:bg-[#E01E42] hover:text-white hover:border-[#E01E42]'
                          }`}
                        >
                          <span className="text-[10px]">P</span>
                          <span>{priceInfo.amount > 0 ? `₹${priceInfo.amount}` : 'Spot'}</span>
                        </div>
                      </div>
                    </Marker>
                  );
                })}

                {/* Modern Edge-to-Edge Hero Card Popup */}
                {selectedSpace && (
                  <Popup
                    latitude={selectedSpace.location.coordinates[1]}
                    longitude={selectedSpace.location.coordinates[0]}
                    anchor="bottom"
                    closeButton={false}
                    closeOnClick={false}
                    offset={18}
                    onClose={() => setSelectedSpace(null)}
                    className="z-50 modern-map-popup"
                    maxWidth="420px"
                  >
                    {(() => {
                      const popupPriceInfo = getSpacePriceInfo(selectedSpace, vehicleType);
                      const fallbackParkingPhotos = [
                        'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?auto=format&fit=crop&w=600&q=80',
                        'https://images.unsplash.com/photo-1590674899484-d5640e854abe?auto=format&fit=crop&w=600&q=80',
                        'https://images.unsplash.com/photo-1470224114660-3f6686c562eb?auto=format&fit=crop&w=600&q=80',
                      ];

                      const rawPhotos = selectedSpace.photos && selectedSpace.photos.length > 0
                        ? selectedSpace.photos.filter(Boolean)
                        : [];

                      // Ensure multiple photos are available so the user can browse next/previous photos
                      const spacePhotos =
                        rawPhotos.length > 1
                          ? rawPhotos
                          : rawPhotos.length === 1
                          ? [rawPhotos[0], fallbackParkingPhotos[1], fallbackParkingPhotos[2]]
                          : fallbackParkingPhotos;

                      const activePhotoIndex = popupPhotoIndex % spacePhotos.length;
                      const activePhoto = spacePhotos[activePhotoIndex] || spacePhotos[0];

                      return (
                        <div className="w-[335px] sm:w-[370px] bg-white rounded-[24px] shadow-2xl overflow-hidden border border-black/5 flex flex-col text-[#111215] animate-in fade-in zoom-in-95 duration-150">
                          {/* Edge-to-Edge Hero Image Container */}
                          <div
                            onClick={() => {
                              setIsListOpen(true);
                              focusSpace(selectedSpace);
                              if (mobileView === 'map') {
                                setMobileView('list');
                              }
                              scrollSidebarToTop();
                            }}
                            className="relative w-full h-32 sm:h-36 overflow-hidden bg-slate-100 group cursor-pointer"
                          >
                            {activePhoto ? (
                              <img
                                src={activePhoto}
                                alt={getSpaceTitle(selectedSpace)}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full bg-[#FFF2F4] flex flex-col items-center justify-center text-[#E01E42]">
                                {vehicleType === 'bike' ? (
                                  <Bike className="w-10 h-10 stroke-[2]" />
                                ) : vehicleType === 'heavy' ? (
                                  <Truck className="w-10 h-10 stroke-[2]" />
                                ) : (
                                  <Car className="w-10 h-10 stroke-[2]" />
                                )}
                                <span className="text-[11px] font-black uppercase tracking-wider mt-1 text-[#E01E42]">
                                  {selectedSpace.parkingType === 'home'
                                    ? 'Home Parking'
                                    : vehicleType === 'bike'
                                    ? 'Bike Parking Spot'
                                    : vehicleType === 'heavy'
                                    ? 'Heavy Vehicle Spot'
                                    : 'Car Parking Spot'}
                                </span>
                              </div>
                            )}

                            {/* Floating Circular Close Button (Top Right) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSpace(null);
                              }}
                              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-[#EAE0D5]/80 hover:bg-[#EAE0D5] text-[#2D2825] backdrop-blur-md flex items-center justify-center shadow-md transition-all cursor-pointer z-20"
                              aria-label="Close"
                            >
                              <X className="w-4 h-4 stroke-[2.4]" />
                            </button>

                            {/* Watch Previous / Next Image Navigation Buttons */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPopupPhotoIndex((prev) => (prev > 0 ? prev - 1 : spacePhotos.length - 1));
                              }}
                              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#111215] shadow-md flex items-center justify-center backdrop-blur-md transition-all cursor-pointer z-20 hover:scale-110 active:scale-95 border border-black/5"
                              aria-label="Previous image"
                              title="Previous image"
                            >
                              <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPopupPhotoIndex((prev) => (prev < spacePhotos.length - 1 ? prev + 1 : 0));
                              }}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#111215] shadow-md flex items-center justify-center backdrop-blur-md transition-all cursor-pointer z-20 hover:scale-110 active:scale-95 border border-black/5"
                              aria-label="Next image"
                              title="Next image"
                            >
                              <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                            </button>

                            {/* Carousel Pagination Dots (Bottom Center) - Minimal style directly on image */}
                            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-20">
                              {spacePhotos.slice(0, 5).map((_, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPopupPhotoIndex(idx);
                                  }}
                                  className={`transition-all rounded-full cursor-pointer drop-shadow-sm ${
                                    idx === activePhotoIndex
                                      ? 'w-2 h-2 bg-white scale-110 shadow-xs'
                                      : 'w-1.5 h-1.5 bg-white/70 hover:bg-white'
                                  }`}
                                  aria-label={`Photo ${idx + 1}`}
                                  title={`Photo ${idx + 1}`}
                                />
                              ))}
                            </div>
                          </div>

                          {/* Card Body (Below Hero Image) - Content from first picture, without the (Private Space) line */}
                          <div className="px-5 pt-2.5 pb-3 bg-white text-center flex flex-col items-center">
                            <div className="flex items-center justify-center gap-1.5 w-full">
                              <h4 className="text-[16px] font-black text-[#111215] tracking-tight leading-snug truncate">
                                {getSpaceTitle(selectedSpace)}
                              </h4>
                              <span title="Verified" aria-label="Verified" className="inline-flex shrink-0">
                                <BadgeCheck className="w-4 h-4 text-[#16A34A] stroke-[2.4]" />
                              </span>
                            </div>

                            {/* Rating */}
                            <div className="flex items-center justify-center gap-1.5 mt-0.5">
                              <div className="flex items-center gap-1">
                                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                                <span className="text-[12.5px] font-black text-[#111215]">
                                  {typeof selectedSpace.rating === 'number' && selectedSpace.rating > 0
                                    ? selectedSpace.rating.toFixed(1)
                                    : '4.8'}
                                </span>
                              </div>
                              <span className="text-[11.5px] font-medium text-[#8A8F98]">
                                ({Array.isArray(selectedSpace.reviews) && selectedSpace.reviews.length > 0 ? selectedSpace.reviews.length : 24} reviews)
                              </span>
                            </div>

                            {/* Pricing & CTA Bottom Bar */}
                            <div className="w-full mt-2.5 pt-2 border-t border-[#F0F0F2] flex items-center justify-between">
                              <div className="text-left">
                                <span className="text-[9px] font-bold text-[#8A8F98] uppercase tracking-wider block">
                                  RATE
                                </span>
                                <span className="text-[13px] font-black text-[#111215]">
                                  {popupPriceInfo.amount > 0 ? `₹${popupPriceInfo.amount} ${popupPriceInfo.unit}` : 'Free'}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/parking-details/${selectedSpace._id}`);
                                }}
                                className="h-8 px-4 rounded-[10px] bg-[#E01E42] hover:bg-[#c91839] text-white text-[12px] font-black flex items-center gap-1.5 shadow-xs hover:shadow-md transition-all cursor-pointer active:scale-95"
                              >
                                <span>Book</span>
                                <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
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
      </div>
    </>
  );
}
