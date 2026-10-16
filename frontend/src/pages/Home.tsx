// src/pages/Home.tsx
import React, { useEffect, useState, useCallback, useRef } from 'react';
import 'mapbox-gl/dist/mapbox-gl.css';
import SEO from '../components/SEO';
import Map, { Source, Layer } from 'react-map-gl';
import { toast } from 'react-toastify';
import { useLocation, useNavigate } from 'react-router-dom';
import { ParkingSpace } from '../types/parking';
import ParkingSpaceList from '../components/parking/ParkingSpaceList';
import ParkingMarker from '../components/map/ParkingMarker';
import ParkingPopup from '../components/map/ParkingPopup';
import { useMapContext } from '../context/MapContext';
import { parkingService } from '../services/parking.service';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import { GeocodingResult } from '../utils/geocoding';
import {
  MdLocationOn,
  MdFilterList,
  MdGpsFixed,
  MdSearch,
  MdMyLocation,
  MdClose,
  MdAccessTime,
  MdSchedule,
  MdList,
  MdStar,
  MdLocalOffer,
  MdDirections,
  MdArrowBack,
  MdEditLocation,
  MdZoomOutMap,
  MdChevronLeft,
  MdChevronRight,
  MdPublic,
} from 'react-icons/md';
import { FaParking, FaMapMarkerAlt, FaShieldAlt, FaBolt, FaWheelchair, FaVideo, FaUmbrella } from 'react-icons/fa';
import { Car, Motorbike, CarFront, Truck } from 'lucide-react';
import LoadingScreen from './LoadingScreen';
import { useSocket } from '../context/SocketContext';

export default function Home() {
  const { viewport, setViewport } = useMapContext();
  const { user } = useAuth();
  const socket = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const [parkingSpaces, setParkingSpaces] = useState<ParkingSpace[]>([]);
  const [filteredSpaces, setFilteredSpaces] = useState<ParkingSpace[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<ParkingSpace | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [searchedLocation, setSearchedLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [nearbyModeActive, setNearbyModeActive] = useState(false);
  const [nearbyOrigin, setNearbyOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [nearbyRadiusKm, setNearbyRadiusKm] = useState<number | null>(null);
  const [pendingNearbyRequest, setPendingNearbyRequest] = useState(false);
  const [loading, setLoading] = useState(true);
  const [routeData, setRouteData] = useState<any>(null);
  const [popupTimeout, setPopupTimeout] = useState<NodeJS.Timeout | null>(null);
  const [isPopupHovered, setIsPopupHovered] = useState(false);

  // UI State
  const [showFilters, setShowFilters] = useState(false);
  const [showTimeFilter, setShowTimeFilter] = useState(false);
  const [showHighRatedOnly, setShowHighRatedOnly] = useState(false);
  const [showOffersOnly, setShowOffersOnly] = useState(false);
  const [showAvailableOnly, setShowAvailableOnly] = useState(false);
  const [showPinkParkingOnly, setShowPinkParkingOnly] = useState(false);
  const [ignoreLocation, setIgnoreLocation] = useState(false);
  const [selectedParkingType, setSelectedParkingType] = useState<string>('all');
  const [imageModal, setImageModal] = useState<{
    images: string[];
    index: number;
    title: string;
  } | null>(null);
  // Cycling vehicle-type index for spots marquee (matches Flutter marquee)
  const [marqueeVehicleIdx, setMarqueeVehicleIdx] = useState(0);

  const [directionsModalOpen, setDirectionsModalOpen] = useState(false);
  const [targetCoords, setTargetCoords] = useState<{ lat: number; lng: number; title: string; space: any } | null>(null);

  const handleDirectionsClick = (space: any) => {
    const coords = (space as any).location?.coordinates;
    if (coords && coords.length === 2) {
      setTargetCoords({
        lng: coords[0],
        lat: coords[1],
        title: space.title || space.name || 'Parking Space',
        space: space
      });
      setDirectionsModalOpen(true);
    }
  };

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFilterActive, setIsSearchFilterActive] = useState(false);
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [showNearbyList, setShowNearbyList] = useState(false);

  // Filter chips scroll state
  const chipsScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);

  const checkChipsScroll = useCallback(() => {
    if (chipsScrollRef.current) {
      setCanScrollLeft(chipsScrollRef.current.scrollLeft > 10);
    }
  }, []);

  const scrollChipsRight = useCallback(() => {
    if (chipsScrollRef.current) {
      chipsScrollRef.current.scrollBy({ left: 220, behavior: 'smooth' });
    }
  }, []);

  const handleScrollRightOrShowAllParkings = useCallback(async () => {
    if (chipsScrollRef.current) {
      chipsScrollRef.current.scrollBy({ left: 220, behavior: 'smooth' });
    }

    if (!showNearbyList) {
      setIgnoreLocation(true);
      setNearbyOrigin(null);
      setShowNearbyList(true);

      if (parkingSpaces.length === 0) {
        try {
          setLoading(true);
          const all = await (parkingService as any).getAllSpaces();
          const spacesWithDecor = (all || []).map((s: any) => decorateSpace(s));
          setParkingSpaces(onlyApproved(spacesWithDecor));
        } catch (err) {
          console.error('Failed to load all spaces:', err);
        } finally {
          setLoading(false);
        }
      }
    } else {
      if (!ignoreLocation) {
        setIgnoreLocation(true);
        setNearbyOrigin(null);
      } else {
        setShowNearbyList(false);
      }
    }
  }, [showNearbyList, ignoreLocation, parkingSpaces.length]);

  const scrollChipsLeft = useCallback(() => {
    if (chipsScrollRef.current) {
      chipsScrollRef.current.scrollBy({ left: -220, behavior: 'smooth' });
    }
  }, []);

  // Time filter state
  const [startTime, setStartTime] = useState<string | null>(null);
  const [endTime, setEndTime] = useState<string | null>(null);

  // Filters state
  const [filters, setFilters] = useState({
    amenities: {
      covered: false,
      security: false,
      charging: false,
      cctv: false,
      wheelchair: false,
    },
    priceRange: [0, 1000] as [number, number],
    isPriceFilterActive: false,
  });

  // Easy Parking filter state
  const [showEasyParking, setShowEasyParking] = useState(false);
  const [easyVehicleType, setEasyVehicleType] = useState<string>("all");
  const [easyStartDate, setEasyStartDate] = useState<string>("");
  const [easyStartTimeVal, setEasyStartTimeVal] = useState<string>("");
  const [easyEndDate, setEasyEndDate] = useState<string>("");
  const [easyEndTimeVal, setEasyEndTimeVal] = useState<string>("");
  const [vehicleType, setVehicleType] = useState<string | null>(null);

  useEffect(() => {
    const rounded = getCurrentDateTimeRounded();
    const startD = rounded.split("T")[0];
    const startT = rounded.split("T")[1].slice(0, 5);

    const d = new Date(rounded);
    d.setHours(d.getHours() + 2);
    const endD = d.toISOString().split("T")[0];
    const endT = d.toISOString().split("T")[1].slice(0, 5);

    setEasyStartDate(startD);
    setEasyStartTimeVal(startT);
    setEasyEndDate(endD);
    setEasyEndTimeVal(endT);
  }, []);

  const redirectProcessed = useRef(false);

  // Listen for Easy Parking redirect trigger from landing page search
  useEffect(() => {
    if (location.state?.showHome && !redirectProcessed.current) {
      redirectProcessed.current = true;
      if (location.state.searchedLocation) {
        setSearchedLocation(location.state.searchedLocation);
        setViewport(prev => ({
          ...prev,
          latitude: location.state.searchedLocation.lat,
          longitude: location.state.searchedLocation.lng,
          zoom: 16
        }));
        if (location.state.searchQuery) {
          setSearchQuery(location.state.searchQuery);
        }
        // Fetch spaces with the new location and optional popup trigger
        const fetchRedirectData = async () => {
          try {
            setLoading(true);
            const spaces = await parkingService.getNearbySpaces(
              location.state.searchedLocation.lat,
              location.state.searchedLocation.lng,
              startTime ?? undefined,
              endTime ?? undefined,
              true,
              vehicleType ?? undefined
            );
            const spacesWithDecor = (spaces || []).map((s: any) => decorateSpace(s));
            setParkingSpaces(onlyApproved(spacesWithDecor));
          } catch (err) {
            console.error(err);
          } finally {
            setLoading(false);
          }
        };
        fetchRedirectData();
      }
      if (location.state.showEasyParkingPopup) {
        setShowEasyParking(true);
      }
    }
  }, [location.state]);


  // detect dark theme from html class (keeps map style consistent)
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const obs = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Get current datetime rounded to nearest 30 minutes in 24-hour format
  const getCurrentDateTimeRounded = () => {
    const now = new Date();
    const minutes = now.getMinutes();
    const roundedMinutes = minutes < 30 ? 30 : 0;
    now.setMinutes(roundedMinutes, 0, 0);
    if (roundedMinutes === 0 && minutes >= 30) {
      now.setHours(now.getHours() + 1);
    }
    return now.toISOString().slice(0, 16);
  };


  // Get maximum date (current date + 30 days)
  const getMaxDateTime = () => {
    const maxDate = new Date();
    maxDate.setDate(maxDate.getDate() + 30);
    return maxDate.toISOString().slice(0, 16);
  };

  // Validate time selection
  const validateTimeSelection = (start: string, end: string) => {
    const startDate = new Date(start);
    const endDate = new Date(end);
    const now = new Date();

    if (startDate < now) {
      toast.error('Start time cannot be in the past');
      return false;
    }

    if (endDate <= startDate) {
      toast.error('End time must be after start time');
      return false;
    }

    const diffMinutes = (endDate.getTime() - startDate.getTime()) / (1000 * 60);
    if (diffMinutes < 30) {
      toast.error('Minimum booking duration is 30 minutes');
      return false;
    }

    return true;
  };

  // Format time for display in 24-hour format
  const formatDisplayTime = (datetime: string) => {
    if (!datetime) return '';
    const date = new Date(datetime);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).replace('AM', '').replace('PM', '').trim();
  };

  // ---------- price meta helper ----------
  const computePriceMeta = (space: any) => {
    const baseRaw = space?.priceParking ?? space?.pricePerHour ?? space?.price ?? 0;
    const base = Number(baseRaw) || 0;
    const rawDiscount = space?.discount ?? 0;
    const discount = Number(rawDiscount);
    const clamped = Number.isFinite(discount) ? Math.max(0, Math.min(100, discount)) : 0;
    const discounted = +(base * (1 - clamped / 100)).toFixed(2);
    return {
      basePrice: +base.toFixed(2),
      discountedPrice: discounted,
      discountPercent: clamped,
      hasDiscount: clamped > 0 && discounted < base,
    };
  };
  // --------------------------------------------

  // ---------- time-window availability helper ----------
  function computeAvailableSpotsForWindow(
    space: any,
    start?: string | null,
    end?: string | null
  ): number | undefined {
    if (!start || !end) return undefined;

    // If backend already provided a window-specific number, respect it.
    if (typeof space.availableSpots === 'number' && !Number.isNaN(space.availableSpots)) {
      return space.availableSpots;
    }

    // Derive from total capacity & overlapping bookings/reservations
    const total =
      Number(space.totalSpots ?? space.total_slots ?? space.capacity ?? space.slotCount ?? space.total ?? 0) || 0;
    if (total <= 0) return undefined;

    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return undefined;

    const bookings: any[] = Array.isArray(space.bookings)
      ? space.bookings
      : Array.isArray(space.reservations)
        ? space.reservations
        : [];

    let used = 0;
    for (const b of bookings) {
      const bs = new Date(b.startTime ?? b.start ?? b.from ?? b.checkIn ?? b.begin ?? '').getTime();
      const be = new Date(b.endTime ?? b.end ?? b.to ?? b.checkOut ?? b.finish ?? '').getTime();
      if (!Number.isFinite(bs) || !Number.isFinite(be)) continue;

      const overlaps = bs < e && be > s;
      const status = String(b.status ?? '').toLowerCase();
      const isCancelled = ['cancelled', 'canceled', 'void', 'refunded'].includes(status);

      if (overlaps && !isCancelled) {
        const qty = Number(b.quantity ?? b.qty ?? 1);
        used += Number.isFinite(qty) ? Math.max(0, qty) : 1;
      }
    }

    return Math.max(0, total - used);
  }

  // small helper to attach price + computed availability in one place
  const decorateSpace = (s: any) => {
    const computedAvail = computeAvailableSpotsForWindow(s, startTime, endTime);
    return {
      ...s,
      __price: s.__price ?? computePriceMeta(s),
      ...(computedAvail !== undefined ? { availableSpots: computedAvail } : {}),
    };
  };
  // -------------------------------------------------------------

  // ---------- only-approve helper ----------
  const onlyApproved = (spaces: any[] | undefined | null) => {
    if (!Array.isArray(spaces)) return [];
    return spaces.filter((s) => {
      const status = String(s?.status || '').toLowerCase();
      const online = typeof s?.isOnline !== 'undefined' ? Boolean(s.isOnline) : false;
      return status === 'submitted' && online;
    });
  };

  // -------------------------------------------------------------

  const getDistanceKm = (lat1: number, lng1: number, lat2: number, lng2: number) => {
    const toRad = (value: number) => (value * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  // Marquee: cycle vehicle-type index every 2s (matches Flutter _marqueeTimer)
  useEffect(() => {
    const t = setInterval(() => setMarqueeVehicleIdx((p) => (p + 1) % 3), 2000);
    return () => clearInterval(t);
  }, []);

  // Keep filteredSpaces in sync with parkingSpaces + quick-filters
  useEffect(() => {
    let spaces = [...parkingSpaces];
    if (showHighRatedOnly) spaces = spaces.filter((s: any) => Number(s.rating ?? s.averageRating ?? 0) >= 3.5);
    if (showOffersOnly) spaces = spaces.filter((s: any) => (s as any).__price?.hasDiscount);
    if (showAvailableOnly) spaces = spaces.filter((s: any) => Number(s.availableSpots ?? 0) > 0);
    if (showPinkParkingOnly) spaces = spaces.filter((s: any) => s.pinkParking === true);
    if (selectedParkingType && selectedParkingType !== 'all') {
      spaces = spaces.filter((s: any) => (s.parkingType || 'private') === selectedParkingType);
    }
    if (!ignoreLocation && nearbyOrigin && nearbyRadiusKm != null) {
      spaces = spaces.filter((s: any) => {
        const coords = s.location?.coordinates;
        if (!coords || coords.length < 2) return false;
        return getDistanceKm(nearbyOrigin.lat, nearbyOrigin.lng, coords[1], coords[0]) <= nearbyRadiusKm;
      });
    }
    setFilteredSpaces(spaces);
  }, [parkingSpaces, showHighRatedOnly, showOffersOnly, showAvailableOnly, showPinkParkingOnly, selectedParkingType, nearbyOrigin, nearbyRadiusKm, ignoreLocation]);

  useEffect(() => {
    if (location.state?.nearby) {
      setPendingNearbyRequest(true);
    }
  }, [location.state?.nearby]);

  useEffect(() => {
    if (!pendingNearbyRequest || !currentLocation) return;
    setNearbyModeActive(true);
    setNearbyOrigin(currentLocation);
    setNearbyRadiusKm(3);
    setIsSearchFilterActive(false);
    setSearchedLocation(null);
    setSearchQuery('');
    setViewport({ ...viewport, latitude: currentLocation.lat, longitude: currentLocation.lng, zoom: 16 });
    loadDefaultParkingMarkers(currentLocation.lat, currentLocation.lng);
    toast.success('Showing parking within 3 km');
    setPendingNearbyRequest(false);
  }, [pendingNearbyRequest, currentLocation]);

  // Socket: handle realtime park updates & respect time filter
  useEffect(() => {
    if (!socket) return;

    const handleParkingUpdate = (data: any) => {
      if (!data) return;
      const parkingId = data.parkingId || data._id || data.id;
      const availableSpots =
        typeof data.availableSpots === 'number' ? data.availableSpots : data.available || data.availableSpots;
      if (!parkingId || (availableSpots !== undefined && (typeof availableSpots !== 'number' || isNaN(availableSpots)))) {
      }

      setParkingSpaces((prev) => {
        const pid = String(parkingId);
        const foundIdx = prev.findIndex((s: any) => {
          const sid = s._id ? (typeof s._id === 'string' ? s._id : String(s._id)) : s.id;
          return sid === pid;
        });

        const incomingStatus = String(data.status || '').toLowerCase();
        const incomingOnline = typeof data.isOnline !== 'undefined' ? Boolean(data.isOnline) : true;

        if ((incomingStatus && incomingStatus !== 'submitted') || incomingOnline === false) {
          if (foundIdx >= 0) {
            const copy = [...prev];
            copy.splice(foundIdx, 1);
            return copy;
          }
          return prev;
        }

        if (startTime && endTime && typeof availableSpots === 'number' && availableSpots <= 0) {
          if (foundIdx >= 0) {
            const copy = [...prev];
            copy.splice(foundIdx, 1);
            return copy;
          }
          return prev;
        }

        if (foundIdx >= 0) {
          const copy = [...prev];
          copy[foundIdx] = {
            ...copy[foundIdx],
            ...data,
            ...(typeof availableSpots === 'number' ? { availableSpots } : {}),
          };
          return copy;
        } else {
          if ((data.status && String(data.status).toLowerCase() !== 'submitted') || (typeof data.isOnline !== 'undefined' && !data.isOnline)) {
            return prev;
          }
          if (startTime && endTime && typeof availableSpots === 'number' && availableSpots <= 0) {
            return prev;
          }
          const newSpace = { ...data, __price: data.__price ?? computePriceMeta(data) };
          return [newSpace, ...prev];
        }
      });

      // filteredSpaces mirror
      setFilteredSpaces((prev) => {
        const pid = String(parkingId);
        const foundIdx = prev.findIndex((s: any) => {
          const sid = s._id ? (typeof s._id === 'string' ? s._id : String(s._id)) : s.id;
          return sid === pid;
        });

        const incomingStatus = String(data.status || '').toLowerCase();
        const incomingOnline = typeof data.isOnline !== 'undefined' ? Boolean(data.isOnline) : true;

        if ((incomingStatus && incomingStatus !== 'submitted') || incomingOnline === false) {
          if (foundIdx >= 0) {
            const copy = [...prev];
            copy.splice(foundIdx, 1);
            return copy;
          }
          return prev;
        }

        if (startTime && endTime && typeof availableSpots === 'number' && availableSpots <= 0) {
          if (foundIdx >= 0) {
            const copy = [...prev];
            copy.splice(foundIdx, 1);
            return copy;
          }
          return prev;
        }

        if (foundIdx >= 0) {
          const copy = [...prev];
          copy[foundIdx] = {
            ...copy[foundIdx],
            ...data,
            ...(typeof availableSpots === 'number' ? { availableSpots } : {}),
          };
          return copy;
        } else {
          if ((data.status && String(data.status).toLowerCase() !== 'submitted') || (typeof data.isOnline !== 'undefined' && !data.isOnline)) return prev;
          if (startTime && endTime && typeof availableSpots === 'number' && availableSpots <= 0) return prev;
          const newSpace = { ...data, __price: data.__price ?? computePriceMeta(data) };
          return [newSpace, ...prev];
        }
      });

      // Selected space
      setSelectedSpace((prev) => {
        if (!prev) return prev;
        const sid = prev._id ? (typeof prev._id === 'string' ? prev._id : String(prev._id)) : (prev as any).id;
        if (sid === String(parkingId)) {
          if ((data.status && String(data.status).toLowerCase() !== 'submitted') || (typeof data.isOnline !== 'undefined' && !data.isOnline)) {
            return null;
          }
          if (startTime && endTime && typeof availableSpots === 'number' && availableSpots <= 0) {
            return null;
          }
          return { ...prev, ...(typeof availableSpots === 'number' ? { availableSpots } : {}), ...data } as any;
        }
        return prev;
      });
    };

    socket.on('parking-updated', handleParkingUpdate);
    socket.on('parking-released', handleParkingUpdate);

    return () => {
      socket.off('parking-updated', handleParkingUpdate);
      socket.off('parking-released', handleParkingUpdate);
    };
  }, [socket, startTime, endTime]);

  // Debounced popup close
  const debouncedClosePopup = useCallback(() => {
    if (popupTimeout) clearTimeout(popupTimeout);
    if (!isPopupHovered) {
      const timeout = setTimeout(() => setSelectedSpace(null), 300);
      setPopupTimeout(timeout);
    }
  }, [popupTimeout, isPopupHovered]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (popupTimeout) clearTimeout(popupTimeout);
    };
  }, [popupTimeout]);

  const openImageModal = useCallback((space: any, startIndex = 0) => {
    const images = [...((space?.images as string[] | undefined) ?? []), ...((space?.photos as string[] | undefined) ?? [])]
      .filter(Boolean)
      .filter((img, index, arr) => arr.indexOf(img) === index);

    if (!images.length) return;

    setImageModal({
      images,
      index: Math.min(Math.max(startIndex, 0), images.length - 1),
      title: space?.title ?? space?.name ?? 'Parking Space',
    });
  }, []);

  const closeImageModal = useCallback(() => setImageModal(null), []);

  const showPrevImage = useCallback(() => {
    setImageModal((prev) =>
      prev
        ? {
          ...prev,
          index: prev.index === 0 ? prev.images.length - 1 : prev.index - 1,
        }
        : prev
    );
  }, []);

  const showNextImage = useCallback(() => {
    setImageModal((prev) =>
      prev
        ? {
          ...prev,
          index: prev.index === prev.images.length - 1 ? 0 : prev.index + 1,
        }
        : prev
    );
  }, []);

  useEffect(() => {
    if (!imageModal) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeImageModal();
      if (event.key === 'ArrowLeft' && imageModal.images.length > 1) showPrevImage();
      if (event.key === 'ArrowRight' && imageModal.images.length > 1) showNextImage();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imageModal, closeImageModal, showPrevImage, showNextImage]);

  // ----- Geolocation & initial load -----
  useEffect(() => {
    // If redirecting with searched coordinates, let the location state useEffect handle loading
    if (location.state?.showHome && location.state?.searchedLocation) {
      return;
    }

    const init = async () => {
      try {
        if ('permissions' in navigator) {
          const permission = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
          if (permission.state === 'granted' || permission.state === 'prompt') {
            await getUserLocation();
          } else {
            await setDefaultLocation();
          }
        } else {
          await getUserLocation();
        }
      } catch {
        await setDefaultLocation();
      }
    };

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setDefaultLocation = async () => {
    const defaultLat = 28.6139;
    const defaultLng = 77.2090;
    setViewport({
      ...viewport,
      latitude: defaultLat,
      longitude: defaultLng,
      zoom: 16,
      pitch: 30,
      bearing: -10,
    });
    setCurrentLocation({ lat: defaultLat, lng: defaultLng });
    await loadDefaultParkingMarkers(defaultLat, defaultLng);
    setLoading(false);
  };

  const getUserLocation = async () => {
    if (!navigator.geolocation) {
      await setDefaultLocation();
      return;
    }

    return new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          setViewport({
            ...viewport,
            latitude,
            longitude,
            zoom: 16,
            pitch: 35,
            bearing: -12,
          });
          setCurrentLocation({ lat: latitude, lng: longitude });
          await loadDefaultParkingMarkers(latitude, longitude);
          setLoading(false);
          resolve();
        },
        async (error) => {
          console.error('Location error:', error);
          toast.error(
            <div className="flex items-center justify-between">
              <span>Could not get your location. Please enable location services.</span>
              <button
                onClick={() => {
                  if (navigator.userAgent.includes('Chrome')) {
                    window.open('chrome://settings/content/location', '_blank');
                  } else if (navigator.userAgent.includes('Firefox')) {
                    window.open('about:preferences#privacy', '_blank');
                  } else {
                    window.open('chrome://settings/content/location', '_blank');
                  }
                }}
                className="bg-blue-600 text-white px-3 py-1 ml-2 rounded-lg hover:bg-blue-700 text-sm transition-all duration-300 hover:scale-105"
              >
                Enable Location
              </button>
            </div>,
            { autoClose: false }
          );
          await setDefaultLocation();
          resolve();
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
      );
    });
  };

  // Load default markers (only approved). Respects startTime/endTime.
  const loadDefaultParkingMarkers = async (lat: number, lng: number) => {
    try {
      setLoading(true);
      if (typeof (parkingService as any).getAllSpaces === 'function') {
        try {
          // pass onlyAvailable = true so backend filters by availability for given interval
          const all = await (parkingService as any).getAllSpaces(startTime ?? undefined, endTime ?? undefined, true, vehicleType ?? undefined);
          if (Array.isArray(all) && all.length > 0) {
            let allowed = onlyApproved(all).map((s) => decorateSpace(s));

            if (startTime && endTime) {
              allowed = allowed.filter((s: any) => Number(s.availableSpots) > 0);
            }

            setParkingSpaces(allowed);
            return;
          }
        } catch (err) {
          console.warn('getAllSpaces failed, falling back to getNearbySpaces', err);
        }
      }

      const spaces = await parkingService.getNearbySpaces(
        lat,
        lng,
        startTime ?? undefined,
        endTime ?? undefined,
        true,
        vehicleType ?? undefined
      );

      let allowed = onlyApproved(spaces).map((s) => decorateSpace(s));

      if (startTime && endTime) {
        allowed = allowed.filter((s: any) => Number(s.availableSpots) > 0);
      }

      setParkingSpaces(allowed || []);
    } catch (err) {
      console.error('Failed to load default parking markers', err);
      setParkingSpaces([]);
      toast.error('Failed to load parking markers.');
    } finally {
      setLoading(false);
    }
  };

  // Fetch nearby when searching or fetching all (only approved)

  // ----- Handlers -----
  const handleSearchByCurrentLocation = () => {
    setIgnoreLocation(false);
    if (currentLocation) {
      setNearbyModeActive(true);
      setNearbyOrigin(currentLocation);
      setNearbyRadiusKm(3);
      setIsSearchFilterActive(false);
      setSearchedLocation(null);
      setSearchQuery('');
      setViewport({ ...viewport, latitude: currentLocation.lat, longitude: currentLocation.lng, zoom: 16 });
      loadDefaultParkingMarkers(currentLocation.lat, currentLocation.lng);
      toast.success('Showing parking spaces within 3 km');
    } else {
      toast.info('Current location not available.');
    }
  };

  const handleMarkerClick = async (space: ParkingSpace) => {
    setSelectedSpace(space);
    if (popupTimeout) clearTimeout(popupTimeout);

    setViewport({
      ...viewport,
      latitude: space.location.coordinates[1],
      longitude: space.location.coordinates[0],
    });

    if (currentLocation) {
      const { lat: originLat, lng: originLng } = currentLocation;
      const [destLng, destLat] = space.location.coordinates;
      await fetchRoute(originLat, originLng, destLat, destLng);
    }
  };

  const handleMarkerHover = (space: ParkingSpace) => {
    setSelectedSpace(space);
    if (popupTimeout) clearTimeout(popupTimeout);
  };

  const handlePopupMouseEnter = () => {
    setIsPopupHovered(true);
    if (popupTimeout) clearTimeout(popupTimeout);
  };

  const handlePopupMouseLeave = () => {
    setIsPopupHovered(false);
    debouncedClosePopup();
  };

  const handleClosePopup = () => {
    setSelectedSpace(null);
    if (popupTimeout) clearTimeout(popupTimeout);
  };

  const handleBackButton = () => {
    navigate('/', { replace: true, state: { showFront: true } });
  };

  const handleFilterToggle = (amenity: string) => {
    setFilters((prev) => ({
      ...prev,
      amenities: {
        ...prev.amenities,
        [amenity]: !prev.amenities[amenity as keyof typeof prev.amenities],
      },
    }));
  };

  const handlePriceRangeChange = (min: number, max: number) => {
    setFilters((prev) => ({
      ...prev,
      priceRange: [min, max],
      isPriceFilterActive: true,
    }));
  };

  const clearAllFilters = () => {
    setFilters({
      amenities: {
        covered: false,
        security: false,
        charging: false,
        cctv: false,
        wheelchair: false,
      },
      priceRange: [0, 1000],
      isPriceFilterActive: false,
    });
    setSearchQuery('');
    setIsSearchFilterActive(false);
  };

  const getActiveFilterCount = () => {
    const activeAmenities = Object.values(filters.amenities).filter(Boolean).length;
    const isPriceFiltered = filters.isPriceFilterActive;
    const hasSearchQuery = isSearchFilterActive && searchQuery.trim() !== '';
    return activeAmenities + (isPriceFiltered ? 1 : 0) + (hasSearchQuery ? 1 : 0);
  };

  const fetchRoute = async (originLat: number, originLng: number, destLat: number, destLng: number) => {
    try {
      const response = await axios.get(
        `https://api.mapbox.com/directions/v5/mapbox/driving/${originLng},${originLat};${destLng},${destLat}`,
        {
          params: {
            alternatives: false,
            geometries: 'geojson',
            overview: 'full',
            steps: true,
            access_token:
              'pk.eyJ1IjoicGFya2Vhc2UxIiwiYSI6ImNtNGN1M3pmZzBkdWoya3M4OGFydjgzMzUifQ.wbsW51a7zFMq0yz0SeV6_A',
          },
        }
      );
      setRouteData(response.data.routes[0]);
    } catch (error) {
      console.error('Route fetch error:', error);
    }
  };

  const handleGoToCurrentLocation = () => {
    setIgnoreLocation(false);
    if (currentLocation) {
      setNearbyModeActive(true);
      setNearbyOrigin(currentLocation);
      setNearbyRadiusKm(3);
      setSearchedLocation(null);
      setSearchQuery('');
      setViewport({ ...viewport, latitude: currentLocation.lat, longitude: currentLocation.lng, zoom: 16 });
      loadDefaultParkingMarkers(currentLocation.lat, currentLocation.lng);
    } else {
      toast.info('Current location not available.');
    }
  };

  const handleBookNow = (space: ParkingSpace) => {
    navigate(`/parking-details/${space._id}`);
  };

  const handleDirections = async (space: ParkingSpace) => {
    if (!currentLocation) { toast.info('Current location not available.'); return; }
    const [destLng, destLat] = (space as any).location.coordinates;
    await fetchRoute(currentLocation.lat, currentLocation.lng, destLat, destLng);
    setSelectedSpace(space);
    setViewport({ ...viewport, latitude: destLat, longitude: destLng });
  };

  // Display-friendly location label
  const locationLabel = searchQuery.trim()
    ? searchQuery.split(',')[0]
    : currentLocation
      ? `${currentLocation.lat.toFixed(3)}, ${currentLocation.lng.toFixed(3)}${nearbyModeActive ? ' · 3 km' : ''}`
      : 'Locating…';

  const [showLocationSearch, setShowLocationSearch] = useState(false);

  // Route layer setup
  const routeLayer = {
    id: 'route',
    type: 'line',
    source: 'route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#ff3b30', 'line-width': 5, 'line-opacity': 0.88 },
  };

  const routeSourceData = routeData ? { type: 'Feature', geometry: routeData.geometry } : null;

  // Mapbox geocoding for the search box
  const searchLocations = async (query: string) => {
    if (query.length < 3) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    try {
      const response = await axios.get(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json`,
        {
          params: {
            access_token:
              'pk.eyJ1IjoicGFya2Vhc2UxIiwiYSI6ImNtNGN1M3pmZzBkdWoya3M4OGFydjgzMzUifQ.wbsW51a7zFMq0yz0SeV6_A',
            limit: 5,
            types: 'place,locality,neighborhood,address',
            proximity: currentLocation ? `${currentLocation.lng},${currentLocation.lat}` : undefined,
          },
        }
      );

      const results: GeocodingResult[] = response.data.features.map((feature: any) => ({
        latitude: feature.center[1],
        longitude: feature.center[0],
        placeName: feature.place_name ?? feature.text ?? '',
      }));

      setSearchResults(results);
      setShowSearchResults(true);
    } catch (error) {
      console.error('Geocoding error:', error);
      toast.error('Failed to search locations');
    }
  };

  // When user selects a search suggestion: center map & fetch that area's parkings
  const handleLocationSelect = async (result: GeocodingResult) => {
    setIgnoreLocation(false);
    setIsSearchFilterActive(false);
    setNearbyModeActive(false);
    setNearbyOrigin(null);
    setNearbyRadiusKm(null);
    setPendingNearbyRequest(false);

    setSearchQuery(result.placeName || '');
    setSearchedLocation({ lat: result.latitude, lng: result.longitude });
    setViewport({ ...viewport, longitude: result.longitude, latitude: result.latitude, zoom: 16 });
    setShowSearchResults(false);

    try {
      setLoading(true);
      const spaces = await parkingService.getNearbySpaces(
        result.latitude,
        result.longitude,
        startTime ?? undefined,
        endTime ?? undefined,
        true,
        vehicleType ?? undefined
      );

      const spacesWithDecor = (spaces || []).map((s: any) => decorateSpace(s));

      let allowed = onlyApproved(spacesWithDecor);

      if (startTime && endTime) {
        allowed = allowed.filter((s) => Number(s.availableSpots) > 0);
      }

      setParkingSpaces(allowed);

      if (!allowed || allowed.length === 0) {
        toast.info('No parking spaces found in this area. Try increasing the search radius or remove time filter.');
      } else {
        const placeLabel = (result.placeName ?? '').split(',')[0].trim() || 'this location';
        toast.success(`Found ${allowed.length} parking spaces near ${placeLabel}`);
      }
    } catch (error) {
      toast.error('Failed to fetch parking spaces for the selected location.');
    } finally {
      setLoading(false);
    }
  };

  const debouncedSearch = useCallback(debounce((query: string) => searchLocations(query), 300), [currentLocation]);

  // When user types in input => enable textual filter behavior
  const handleSearchInputChange = async (query: string) => {
    setSearchQuery(query);
    setIsSearchFilterActive(true);
    await searchLocations(query);
    debouncedSearch(query);
  };

  const handleApplyEasyFilters = async () => {
    const startIso = `${easyStartDate}T${easyStartTimeVal}:00`;
    const endIso = `${easyEndDate}T${easyEndTimeVal}:00`;

    if (!validateTimeSelection(startIso, endIso)) {
      return;
    }

    const vType = easyVehicleType === "all" ? null : easyVehicleType;
    setStartTime(startIso);
    setEndTime(endIso);
    setVehicleType(vType);

    try {
      setLoading(true);
      const targetLat = ignoreLocation ? null : (searchedLocation?.lat ?? currentLocation?.lat);
      const targetLng = ignoreLocation ? null : (searchedLocation?.lng ?? currentLocation?.lng);

      if (targetLat && targetLng) {
        const spaces = await parkingService.getNearbySpaces(
          targetLat,
          targetLng,
          startIso,
          endIso,
          true,
          vType ?? undefined
        );
        let spacesWithDecor = (spaces || []).map((s: any) => decorateSpace(s));
        let allowed = onlyApproved(spacesWithDecor);
        allowed = allowed.filter((s) => Number(s.availableSpots) > 0);
        setParkingSpaces(allowed);
      } else {
        const spaces = await parkingService.getAllSpaces(startIso, endIso, true, vType ?? undefined);
        let spacesWithDecor = (spaces || []).map((s: any) => decorateSpace(s));
        let allowed = onlyApproved(spacesWithDecor);
        allowed = allowed.filter((s) => Number(s.availableSpots) > 0);
        setParkingSpaces(allowed);
      }
      toast.success("🎯 Filters applied successfully!");
      setShowEasyParking(false);
    } catch (err) {
      console.error(err);
      toast.error("Failed to apply filters.");
    } finally {
      setLoading(false);
    }
  };

  // Apply time filter
  const applyTimeFilter = async () => {
    if (startTime && endTime && !validateTimeSelection(startTime, endTime)) {
      return;
    }
    try {
      setLoading(true);
      const targetLat = ignoreLocation ? null : (currentLocation?.lat);
      const targetLng = ignoreLocation ? null : (currentLocation?.lng);
      if (targetLat && targetLng) {
        const spaces = await parkingService.getNearbySpaces(
          targetLat,
          targetLng,
          startTime ?? undefined,
          endTime ?? undefined,
          true,
          vehicleType ?? undefined
        );
        let spacesWithDecor = (spaces || []).map((s: any) => decorateSpace(s));
        let allowed = onlyApproved(spacesWithDecor);
        if (startTime && endTime) allowed = allowed.filter((s) => Number(s.availableSpots) > 0);
        setParkingSpaces(allowed);
      } else {
        const spaces = await parkingService.getAllSpaces(startTime ?? undefined, endTime ?? undefined, true, vehicleType ?? undefined);
        let spacesWithDecor = (spaces || []).map((s: any) => decorateSpace(s));
        let allowed = onlyApproved(spacesWithDecor);
        if (startTime && endTime) allowed = allowed.filter((s) => Number(s.availableSpots) > 0);
        setParkingSpaces(allowed);
      }
      toast.success('🎯 Time filter applied successfully!');
      setShowTimeFilter(false);
    } catch (err) {
      console.error('Failed to refresh parking for selected time window', err);
      toast.error('Unable to apply time filter.');
    } finally {
      setLoading(false);
    }
  };

  // Clear time filter
  const clearTimeFilter = async () => {
    setStartTime(null);
    setEndTime(null);
    setVehicleType(null);
    setEasyVehicleType("all");
    try {
      setLoading(true);
      if (currentLocation && !ignoreLocation) {
        const spaces = await parkingService.getNearbySpaces(currentLocation.lat, currentLocation.lng);
        const spacesWithDecor = (spaces || []).map((s: any) => decorateSpace(s));
        setParkingSpaces(onlyApproved(spacesWithDecor));
      } else {
        const spaces = await parkingService.getAllSpaces();
        const spacesWithDecor = (spaces || []).map((s: any) => decorateSpace(s));
        setParkingSpaces(onlyApproved(spacesWithDecor));
      }
      toast.info('🕒 Filters cleared');
      setShowTimeFilter(false);
    } finally {
      setLoading(false);
    }
  };

  // ----- Sidebar drag logic -----
  const [sidebarPos, setSidebarPos] = useState({ top: 160, left: 16 });
  const draggingRef = useRef(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const sidebarRef = useRef<HTMLDivElement | null>(null);

  const onPointerDownSidebar = (e: React.PointerEvent) => {
    draggingRef.current = true;
    const rect = sidebarRef.current?.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    dragOffset.current = {
      x: startX - (rect?.left ?? 0),
      y: startY - (rect?.top ?? 0),
    };
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMoveWindow = (e: PointerEvent) => {
    if (!draggingRef.current) return;
    const x = e.clientX - dragOffset.current.x;
    const y = e.clientY - dragOffset.current.y;
    const padding = 12;
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const sidebarW = sidebarRef.current?.offsetWidth ?? 384;
    const sidebarH = sidebarRef.current?.offsetHeight ?? 480;
    const left = Math.max(padding, Math.min(winW - sidebarW - padding, x));
    const top = Math.max(padding, Math.min(winH - sidebarH - padding, y));
    setSidebarPos({ left, top });
  };

  const onPointerUpWindow = () => {
    draggingRef.current = false;
  };

  useEffect(() => {
    window.addEventListener('pointermove', onPointerMoveWindow);
    window.addEventListener('pointerup', onPointerUpWindow);
    window.addEventListener('pointercancel', onPointerUpWindow);
    return () => {
      window.removeEventListener('pointermove', onPointerMoveWindow);
      window.removeEventListener('pointerup', onPointerUpWindow);
      window.removeEventListener('pointercancel', onPointerUpWindow);
    };
  }, []);

  // ── Card helpers (matching Flutter ParkingCarouselCard logic) ──────────────

  const VEHICLE_LABELS = ['2W', '4W', 'HV'];
  const VEHICLE_KEYS = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];

  const getPriceRows = (space: any) => {
    const p = space.pricing;
    if (p?.hourly) {
      return VEHICLE_KEYS.map((k, i) => {
        const cat = p.hourly[k];
        const price = cat?.startingPrice ?? (typeof cat === 'number' ? cat : null);
        return { label: VEHICLE_LABELS[i], value: price != null ? `₹${Math.round(price)}` : null, unit: '/hr' };
      });
    }
    if (p?.day) {
      return VEHICLE_KEYS.map((k, i) => {
        const price = p.day[k];
        return { label: VEHICLE_LABELS[i], value: price != null ? `₹${Math.round(price)}` : null, unit: '/day' };
      });
    }
    // flat price fallback
    const base = space.__price?.discountedPrice ?? space.__price?.basePrice ?? space.priceParking ?? space.pricePerHour ?? 0;
    return VEHICLE_LABELS.map((lbl) => ({ label: lbl, value: lbl === '4W' ? `₹${Math.round(base)}` : null, unit: '/hr' }));
  };

  const getVehicleSpots = (space: any): { label: string; avail: number; total: number }[] | null => {
    const spots = space.vehicleSpots;
    const avail = space.availableVehicleSpots;
    if (spots && avail) {
      const result = VEHICLE_KEYS
        .map((k, i) => ({ label: VEHICLE_LABELS[i], avail: Number(avail[k] ?? 0), total: Number(spots[k] ?? 0) }))
        .filter((s) => s.total > 0);
      if (result.length > 0) return result;
    }
    return null;
  };

  const AMENITY_MAP: Record<string, string> = {
    covered: 'Covered', security: 'Security', ev_charging: 'EV',
    'ev charging': 'EV', charging: 'EV', cctv: 'CCTV',
    accessible: 'Accessible', wheelchair: 'Accessible',
    concrete_surface: 'Concrete', 'concrete surface': 'Concrete',
    valet_parking: 'Valet', 'valet parking': 'Valet',
    open_land: 'Open', 'open land': 'Open',
  };
  const getAmenityLabel = (a: string) => AMENITY_MAP[a.toLowerCase()] ?? a;

  const activeFilterCount = getActiveFilterCount();
  const chipClass = (active: boolean) =>
    `flex-shrink-0 inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-xs font-extrabold shadow-md backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 ${
      active
        ? 'border-rose-500 bg-rose-500 text-white shadow-rose-500/30'
        : 'border-white/60 bg-white/80 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800'
    }`;
  const panelClass =
    'glass-panel rounded-3xl border border-white/60 dark:border-white/10 shadow-2xl backdrop-blur-xl';
  const inputClass =
    'w-full glass-input rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-450 focus:outline-none transition-all';

  // ----- Loading UI -----
  if (loading) {
    return (
      <div className="flex h-[calc(100vh-64px)] items-center justify-center">
        <LoadingScreen />
      </div>
    );
  }

  // ----- Render -----
  return (
    <>
      <SEO
        title="Find Parking Near You – ParkYourVehicles"
        description="Search and book nearby parking spots on the map. View real-time availability, pricing and directions. ParkYourVehicles makes parking easy."
        keywords="find parking near me, parking map, available parking, real-time parking, book parking space, parking location"
        url="https://parking.slogsolutions.com/find"
      />
    <div
      className="relative h-[calc(100vh-64px)] overflow-hidden bg-slate-100/60 dark:bg-slate-950 text-slate-900 dark:text-white"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-44 bg-gradient-to-b from-[#f6f3ee]/95 via-[#f6f3ee]/54 to-transparent dark:from-[#0f1012]/95 dark:via-[#0f1012]/54" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-44 bg-gradient-to-t from-black/20 to-transparent" />
      {/* ── Google Maps-style Top Bar (Search on Left + Chips on Right + Scroll Button) ── */}
      <div className="absolute left-3 right-3 sm:left-4 sm:right-4 top-3 sm:top-4 z-30 animate-fade-in-down">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full">
          
          {/* Left: Google Maps-style Search Bar */}
          <div className="relative w-full sm:w-[360px] md:w-[400px] shrink-0">
            <div className="flex items-center h-12 w-full rounded-full bg-white dark:bg-slate-900 shadow-[0_4px_16px_rgba(0,0,0,0.12)] px-3 transition-all focus-within:shadow-[0_4px_20px_rgba(0,0,0,0.18)]">
              {/* Back button */}
              <button
                type="button"
                onClick={handleBackButton}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition mr-1.5 shrink-0"
                aria-label="Back"
                title="Back"
              >
                <MdArrowBack className="text-xl" />
              </button>

              {/* Search input */}
              <input
                type="text"
                placeholder={locationLabel ? `Parking near ${locationLabel}…` : "Search locations, areas…"}
                value={searchQuery}
                onFocus={() => setShowLocationSearch(true)}
                onChange={(e) => {
                  handleSearchInputChange(e.target.value);
                  setShowLocationSearch(true);
                }}
                className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none border-0 ring-0 focus:ring-0 shadow-none p-0"
              />

              {/* Clear button */}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setShowSearchResults(false);
                    setIsSearchFilterActive(false);
                  }}
                  className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition mr-1 shrink-0"
                  aria-label="Clear search"
                >
                  <MdClose className="text-base" />
                </button>
              )}

              {/* Search Magnifier icon */}
              <span className="grid h-8 w-8 place-items-center text-slate-400 shrink-0">
                <MdSearch className="text-xl" />
              </span>

              {/* Divider */}
              <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1 shrink-0" />

              {/* Directions / GPS button (Teal diamond like Google Maps in Photo 2) */}
              <button
                type="button"
                onClick={handleGoToCurrentLocation}
                className="grid h-8 w-8 place-items-center rounded-full bg-teal-600 hover:bg-teal-700 text-white shadow-sm transition hover:scale-105 shrink-0"
                title="My Location"
                aria-label="My location"
              >
                <MdDirections className="text-base" />
              </button>
            </div>

            {/* Search Results Autocomplete Dropdown */}
            {showLocationSearch && showSearchResults && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 max-h-72 overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 py-1.5 z-50 animate-fade-in-up">
                {searchResults.map((result, index) => (
                  <button
                    key={index}
                    onClick={() => {
                      handleLocationSelect(result);
                      setShowLocationSearch(false);
                    }}
                    className="flex w-full items-center gap-3 border-b border-slate-100 dark:border-slate-800 px-4 py-3 text-left transition last:border-b-0 hover:bg-rose-50/50 dark:hover:bg-slate-800/60"
                  >
                    <span className="grid h-8 w-8 flex-shrink-0 place-items-center rounded-xl bg-rose-500/10 text-rose-600">
                      <MdLocationOn className="text-base" />
                    </span>
                    <div className="min-w-0">
                      {(() => {
                        const placeName = result.placeName ?? '';
                        const parts = placeName.split(',');
                        const label = parts[0]?.trim() || 'Unknown location';
                        const subtitle = parts.slice(1).join(',').trim();
                        return (
                          <>
                            <div className="truncate text-sm font-bold text-slate-900 dark:text-white">{label}</div>
                            <div className="truncate text-xs font-medium text-slate-400">{subtitle}</div>
                          </>
                        );
                      })()}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Scrollable Filter Chips + Right Scroll Button */}
          <div className="relative flex-1 min-w-0 flex items-center">
            {/* Left Scroll Arrow (if scrolled) */}
            {canScrollLeft && (
              <button
                type="button"
                onClick={scrollChipsLeft}
                className="mr-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white dark:bg-slate-900 shadow-md border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition z-10"
                aria-label="Scroll left"
              >
                <MdChevronLeft className="text-xl" />
              </button>
            )}

            {/* Scrollable chips container */}
            <div
              ref={chipsScrollRef}
              onScroll={checkChipsScroll}
              className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-1"
            >
              {/* Nearby Parking List Chip (to the left of Filters) */}
              <button
                type="button"
                onClick={() => setShowNearbyList((prev) => !prev)}
                className={chipClass(showNearbyList)}
                aria-label={showNearbyList ? "Hide nearby parking list" : "Show nearby parking list"}
                title={showNearbyList ? "Hide nearby parking list" : "Show nearby parking list"}
              >
                <FaParking className="text-sm" />
                <span>Nearby Parking{filteredSpaces.length > 0 ? ` (${filteredSpaces.length})` : ''}</span>
              </button>

              <button type="button" onClick={() => setShowFilters(true)} className={chipClass(activeFilterCount > 0)}>
                <MdFilterList className="text-sm" />
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              </button>

              <button type="button" onClick={() => setShowHighRatedOnly(!showHighRatedOnly)} className={chipClass(showHighRatedOnly)}>
                <MdStar className="text-sm" />
                <span>Rated 3.5+</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const newVal = !ignoreLocation;
                  setIgnoreLocation(newVal);
                  if (newVal) {
                    setSearchedLocation(null);
                    setSearchQuery('');
                    setNearbyModeActive(false);
                    setNearbyOrigin(null);
                  } else if (currentLocation) {
                    loadDefaultParkingMarkers(currentLocation.lat, currentLocation.lng);
                  }
                }}
                className={chipClass(ignoreLocation)}
              >
                <MdPublic className="text-sm" />
                <span>Anywhere</span>
              </button>

              <button type="button" onClick={() => setShowOffersOnly(!showOffersOnly)} className={chipClass(showOffersOnly)}>
                <MdLocalOffer className="text-sm" />
                <span>Offers</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPinkParkingOnly(!showPinkParkingOnly)}
                className={showPinkParkingOnly 
                  ? 'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition bg-pink-500 text-white border border-pink-500 shadow-md shadow-pink-500/30 shrink-0'
                  : 'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-800 shadow-md shrink-0'
                }
              >
                <span className="text-[12px] font-black">♀</span>
                <span>Pink Parking</span>
              </button>

              <div className="relative shrink-0">
                <select
                  value={selectedParkingType}
                  onChange={(e) => setSelectedParkingType(e.target.value)}
                  className="rounded-full px-4 py-2 text-xs font-extrabold transition bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-800 shadow-md shrink-0 cursor-pointer outline-none"
                >
                  <option value="all">All Types</option>
                  <option value="private">Private Commercial</option>
                  <option value="government">Government / Smart City</option>
                  <option value="home">Home / Residential</option>
                </select>
              </div>

              <button type="button" onClick={() => setShowTimeFilter(!showTimeFilter)} className={chipClass(Boolean(startTime || endTime))}>
                <MdSchedule className="text-sm" />
                <span>{startTime && endTime ? formatDisplayTime(startTime).slice(0, 8) + '…' : 'Time'}</span>
              </button>

              <button type="button" onClick={() => handleFilterToggle('charging')} className={chipClass(filters.amenities.charging)}>
                <FaBolt className="text-sm" />
                <span>EV Charging</span>
              </button>
            </div>

            {/* Right Scroll Arrow & Show All Parkings Toggle */}
            <button
              type="button"
              onClick={handleScrollRightOrShowAllParkings}
              className="ml-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white dark:bg-slate-900 shadow-md border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition hover:scale-105 z-10"
              aria-label="Scroll right"
              title="Scroll right"
            >
              <MdChevronRight className="text-xl" />
            </button>
          </div>

        </div>
      </div>

        {/* Time Filter Modal - Centered on screen */}
        {showTimeFilter && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/58 p-4 backdrop-blur-sm animate-fade-in">
            <div className={`w-full max-w-md rounded-[1.75rem] p-6 transition-all duration-500 animate-fade-in-up ${panelClass}`}>

              {/* Header */}
              <div className="mb-6 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-lg font-bold text-black dark:text-white">
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#ff3b30]/10 text-[#ff3b30]">
                    <MdSchedule className="text-xl" />
                  </span>
                  Select Parking Time
                  {(startTime || endTime) && (
                    <span className="ml-1 rounded-full bg-emerald-500/12 px-2 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-300">
                      Active
                    </span>
                  )}
                </h3>
                <button
                  onClick={() => setShowTimeFilter(false)}
                  className="grid h-10 w-10 place-items-center rounded-full text-black/42 transition hover:bg-black/5 hover:text-black dark:text-white/52 dark:hover:bg-white/10 dark:hover:text-white"
                  aria-label="Close time filter"
                >
                  <MdClose className="text-xl" />
                </button>
              </div>

              {/* Start Section */}
              <div className="mb-6">
                <label className="mb-2 block text-sm font-bold text-black/70 dark:text-white/70">
                  <MdAccessTime className="mr-1 inline text-[#ff3b30]" />
                  Start
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {/* DATE */}
                  <input
                    type="date"
                    min={getCurrentDateTimeRounded().split("T")[0]}
                    max={getMaxDateTime().split("T")[0]}
                    value={startTime ? startTime.split("T")[0] : ""}
                    onChange={(e) => {
                      const date = e.target.value;
                      const time = startTime ? startTime.split("T")[1] : "09:00";
                      setStartTime(`${date}T${time}`);
                    }}
                    className={inputClass}
                  />

                  {/* TIME */}
                  <select
                    value={startTime ? startTime.split("T")[1].slice(0, 5) : ""}
                    onChange={(e) => {
                      const time = e.target.value;
                      const date = startTime ? startTime.split("T")[0] : getCurrentDateTimeRounded().split("T")[0];
                      setStartTime(`${date}T${time}`);
                    }}
                    className={inputClass}
                  >
                    <option value="">Select Time</option>
                    {Array.from({ length: 24 * 2 }).map((_, idx) => {
                      const hour = Math.floor(idx / 2);
                      const minute = idx % 2 === 0 ? "00" : "30";
                      const hh = hour % 12 === 0 ? 12 : hour % 12;
                      const ampm = hour < 12 ? "AM" : "PM";
                      const value = `${hour.toString().padStart(2, "0")}:${minute}`;
                      const label = `${hh}:${minute} ${ampm}`;
                      return (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* End Section */}
              <div className="mb-6">
                <label className="mb-2 block text-sm font-bold text-black/70 dark:text-white/70">
                  <MdAccessTime className="mr-1 inline text-emerald-500" />
                  End
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {/* DATE */}
                  <input
                    type="date"
                    min={startTime ? startTime.split("T")[0] : getCurrentDateTimeRounded().split("T")[0]}
                    max={getMaxDateTime().split("T")[0]}
                    value={endTime ? endTime.split("T")[0] : ""}
                    onChange={(e) => {
                      const date = e.target.value;
                      const time = endTime ? endTime.split("T")[1] : "10:00";
                      setEndTime(`${date}T${time}`);
                    }}
                    className={inputClass}
                  />

                  {/* TIME */}
                  <select
                    value={endTime ? endTime.split("T")[1].slice(0, 5) : ""}
                    onChange={(e) => {
                      const time = e.target.value;
                      const date = endTime ? endTime.split("T")[0] : getCurrentDateTimeRounded().split("T")[0];
                      setEndTime(`${date}T${time}`);
                    }}
                    className={inputClass}
                    disabled={!startTime}
                  >
                    <option value="">Select Time</option>
                    {Array.from({ length: 24 * 2 }).map((_, idx) => {
                      const hour = Math.floor(idx / 2);
                      const minute = idx % 2 === 0 ? "00" : "30";
                      const hh = hour % 12 === 0 ? 12 : hour % 12;
                      const ampm = hour < 12 ? "AM" : "PM";
                      const value = `${hour.toString().padStart(2, "0")}:${minute}`;
                      const label = `${hh}:${minute} ${ampm}`;
                      return (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Buttons */}
              <div className="flex gap-3">
                <button
                  onClick={applyTimeFilter}
                  disabled={!(startTime && endTime && validateTimeSelection(startTime, endTime))}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-black px-6 py-3 text-sm font-bold text-white shadow-xl shadow-black/15 transition hover:-translate-y-0.5 hover:bg-[#ff3b30] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-black dark:hover:bg-[#ff3b30] dark:hover:text-white"
                >
                  <MdSchedule className="text-lg" />
                  Apply
                </button>

                <button
                  onClick={clearTimeFilter}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-black/10 bg-white px-6 py-3 text-sm font-bold text-black/70 transition hover:-translate-y-0.5 hover:bg-black/5 dark:border-white/10 dark:bg-white/10 dark:text-white/80 dark:hover:bg-white/15"
                >
                  <MdClose className="text-lg" />
                  Clear
                </button>
              </div>

              {/* Info Footer */}
              <div className="mt-5 rounded-2xl border border-black/5 bg-[#f6f3ee] p-3 text-center text-xs font-medium text-black/50 dark:border-white/10 dark:bg-white/[0.07] dark:text-white/50">
                <p className="font-medium mb-1">📅 Pick date and time separately</p>
                <p>Supports AM/PM display • Book up to 30 days in advance</p>
              </div>
            </div>
          </div>
        )}

        {/* ── Filters Bottom Sheet — matches ZomatoStyleFilterSheet exactly ── */}
        {showFilters && (
          <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={() => setShowFilters(false)}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in" />
            <div
              className="relative w-full max-w-lg animate-fade-in-up overflow-hidden rounded-t-[24px] bg-white dark:bg-[#1c1c1e]"
              style={{ maxHeight: '75vh' }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drag handle */}
              <div className="mx-auto mt-3 mb-2 h-1 w-10 rounded-full bg-gray-300 dark:bg-white/20" />

              {/* Header — Flutter: _buildHeader */}
              <div className="flex items-center border-b border-gray-100 px-5 pb-4 pt-2 dark:border-white/10">
                <span className="text-xl font-bold text-[#1A1A1A] dark:text-white">Filters</span>
                {(() => {
                  const cnt = getActiveFilterCount() + (showAvailableOnly ? 1 : 0);
                  return cnt > 0 ? (
                    <span className="ml-2 rounded-xl px-2 py-1 text-xs font-bold text-white" style={{ backgroundColor: '#E23744' }}>
                      {cnt}
                    </span>
                  ) : null;
                })()}
                <div className="ml-auto">
                  <button
                    onClick={() => setShowFilters(false)}
                    className="grid h-9 w-9 place-items-center rounded-full bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-white/70"
                  >
                    <MdClose className="text-lg" />
                  </button>
                </div>
              </div>

              {/* Scrollable body */}
              <div className="overflow-y-auto px-5 pb-28 pt-4" style={{ maxHeight: 'calc(75vh - 140px)' }}>

                {/* Quick Filters — Flutter: _buildTopPicksSection */}
                <div className="mb-6">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ backgroundColor: 'rgba(226,55,68,0.10)' }}>
                      <MdStar className="text-sm" style={{ color: '#E23744' }} />
                    </span>
                    <span className="text-[15px] font-bold text-[#1A1A1A] dark:text-white">Quick Filters</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: 'Available Now', active: showAvailableOnly, onTap: () => setShowAvailableOnly(!showAvailableOnly) },
                      { label: 'Rated 3.5+', active: showHighRatedOnly, onTap: () => setShowHighRatedOnly(!showHighRatedOnly) },
                      { label: 'EV Charging', active: filters.amenities.charging, onTap: () => handleFilterToggle('charging') },
                      { label: 'Offers', active: showOffersOnly, onTap: () => setShowOffersOnly(!showOffersOnly) },
                      { label: 'Pink Parking (Women Only)', active: showPinkParkingOnly, onTap: () => setShowPinkParkingOnly(!showPinkParkingOnly) },
                    ].map(({ label, active, onTap }) => (
                      <button
                        key={label}
                        onClick={onTap}
                        className="flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition"
                        style={{
                          backgroundColor: active ? '#E23744' : '#F5F5F5',
                          color: active ? '#fff' : '#1A1A1A',
                          borderColor: active ? '#E23744' : 'transparent',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* ── Parking Facility Type ── */}
                <div className="mb-6">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ backgroundColor: 'rgba(59,130,246,0.10)' }}>
                      <MdFilterList className="text-sm" style={{ color: '#3B82F6' }} />
                    </span>
                    <span className="text-[15px] font-bold text-[#1A1A1A] dark:text-white">Parking Facility Type</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'all', label: 'All Types' },
                      { id: 'private', label: 'Private Commercial' },
                      { id: 'government', label: 'Government / Smart City' },
                      { id: 'home', label: 'Home / Residential' },
                    ].map(({ id, label }) => {
                      const active = selectedParkingType === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSelectedParkingType(id)}
                          className="flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition"
                          style={{
                            backgroundColor: active ? '#3B82F6' : '#F5F5F5',
                            color: active ? '#fff' : '#1A1A1A',
                            borderColor: active ? '#3B82F6' : 'transparent',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Amenities — Flutter: _buildAmenitiesSection */}
                <div className="mb-6">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-blue-50">
                      <MdFilterList className="text-sm text-blue-500" />
                    </span>
                    <span className="text-[15px] font-bold text-[#1A1A1A] dark:text-white">Amenities</span>
                  </div>
                  <div className="space-y-1.5">
                    {[
                      { id: 'covered', label: 'Covered', Icon: FaUmbrella },
                      { id: 'security', label: 'Security', Icon: FaShieldAlt },
                      { id: 'cctv', label: 'CCTV', Icon: FaVideo },
                      { id: 'wheelchair', label: 'Accessible', Icon: FaWheelchair },
                      { id: 'concrete surface', label: 'Concrete Surface', Icon: FaParking },
                      { id: 'valet parking', label: 'Valet Parking', Icon: FaParking },
                      { id: 'open land', label: 'Open Land', Icon: FaMapMarkerAlt },
                    ].map(({ id, label, Icon }) => {
                      const isActive = filters.amenities[id as keyof typeof filters.amenities] ?? false;
                      return (
                        <button
                          key={id}
                          onClick={() => handleFilterToggle(id)}
                          className="flex w-full items-center gap-3 rounded-2xl p-3 transition"
                          style={{ backgroundColor: isActive ? 'rgba(226,55,68,0.08)' : 'rgba(0,0,0,0.025)' }}
                        >
                          <div
                            className="grid h-9 w-9 place-items-center rounded-xl"
                            style={{ backgroundColor: isActive ? '#E23744' : '#fff', color: isActive ? '#fff' : '#666' }}
                          >
                            <Icon className="text-sm" />
                          </div>
                          <span className="flex-1 text-left text-sm font-medium text-[#1A1A1A] dark:text-white">{label}</span>
                          <div
                            className="flex h-5 w-5 items-center justify-center rounded-full border transition"
                            style={{
                              backgroundColor: isActive ? '#E23744' : '#fff',
                              borderColor: isActive ? '#E23744' : 'rgba(0,0,0,0.2)',
                            }}
                          >
                            {isActive && <span className="text-[10px] font-bold text-white">✓</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Price Range — Flutter: _buildPriceRangeSection */}
                <div>
                  <div className="mb-3 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-green-50">
                      <FaBolt className="text-sm text-green-500" />
                    </span>
                    <span className="text-[15px] font-bold text-[#1A1A1A] dark:text-white">Price Range</span>
                    <span className="ml-auto text-xs font-semibold" style={{ color: '#E23744' }}>
                      {filters.isPriceFilterActive ? `₹${filters.priceRange[0]} – ₹${filters.priceRange[1]}/hr` : 'Any'}
                    </span>
                  </div>
                  <div className="mb-1 flex justify-between text-xs text-gray-400">
                    <span>₹0</span><span>₹1000</span>
                  </div>
                  <input
                    type="range" min="0" max="1000" step="50"
                    value={filters.priceRange[1]}
                    onChange={(e) => handlePriceRangeChange(filters.priceRange[0], parseInt(e.target.value))}
                    className="w-full slider-thumb"
                  />
                </div>
              </div>

              {/* Bottom actions — Flutter: _buildBottomActions (Clear All + Apply) */}
              <div className="absolute bottom-0 left-0 right-0 flex gap-3 border-t border-gray-100 bg-white px-5 py-4 dark:border-white/10 dark:bg-[#1c1c1e]">
                <button
                  onClick={() => { clearAllFilters(); setShowAvailableOnly(false); }}
                  className="flex-1 rounded-2xl border border-gray-200 bg-gray-50 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 dark:border-white/10 dark:bg-white/5 dark:text-white/80"
                >
                  Clear All
                </button>
                <button
                  onClick={() => setShowFilters(false)}
                  className="flex-1 rounded-2xl py-3 text-sm font-bold text-white shadow-md transition hover:opacity-90"
                  style={{ backgroundColor: '#E23744' }}
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Map */}
        <div className="relative h-full animate-fade-in">
          <Map
            {...viewport}
            onMove={(evt) => setViewport(evt.viewState)}
            mapboxAccessToken="pk.eyJ1IjoicGFya2Vhc2UxIiwiYSI6ImNtNGN1M3pmZzBkdWoya3M4OGFydjgzMzUifQ.wbsW51a7zFMq0yz0SeV6_A"
            style={{ width: '100%', height: '100%' }}
            mapStyle={isDark ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11"}
          >
            {/* Current Location Marker */}
            {currentLocation && (
              <ParkingMarker
                latitude={currentLocation.lat}
                longitude={currentLocation.lng}
                color="#3b82f6"
                isCurrentLocation={true}
                icon={FaMapMarkerAlt}
              />
            )}

            {/* Parking markers from filteredSpaces */}
            {filteredSpaces.map((space) => {
              const key =
                typeof (space as any)._id === 'object' && ((space as any)._id as any).toString
                  ? ((space as any)._id as any).toString()
                  : ((space as any)._id as string);
              return (
                <ParkingMarker
                  key={key}
                  space={space}
                  latitude={(space as any).location.coordinates[1]}
                  longitude={(space as any).location.coordinates[0]}
                  onClick={() => handleMarkerClick(space)}
                  onMouseEnter={() => handleMarkerHover(space)}
                  onMouseLeave={debouncedClosePopup}
                  color="#10b981"
                  icon={FaParking}
                />
              );
            })}

            {/* Route visualization */}
            {routeSourceData && (
              <Source id="route" type="geojson" data={routeSourceData}>
                <Layer {...(routeLayer as any)} />
              </Source>
            )}

            {/* Searched location marker */}
            {searchedLocation && (
              <ParkingMarker
                latitude={searchedLocation.lat}
                longitude={searchedLocation.lng}
                color="#ef4444"
                icon={() => <MdLocationOn style={{ fontSize: '28px', color: '#ef4444' }} />}
                isCurrentLocation={false}
              />
            )}

            {/* Popup */}
            {selectedSpace && (
              <ParkingPopup
                space={selectedSpace}
                onClose={handleClosePopup}
                onMouseEnter={handlePopupMouseEnter}
                onMouseLeave={handlePopupMouseLeave}
                user={user ?? null}
                startTime={startTime}
                endTime={endTime}
              />
            )}
          </Map>
        </div>

        {/* ── Parking Panel — right-side vertical scrollable ─ */}
        {showNearbyList && (
          <div
            className="absolute inset-x-3 md:bottom-3 bottom-12 z-30 flex max-h-[52vh] flex-col overflow-hidden rounded-[1.35rem] border border-white/70 bg-white/92 shadow-[0_22px_80px_rgba(0,0,0,0.22)] backdrop-blur-2xl dark:border-white/10 dark:bg-[#171717]/92 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:top-[7.6rem] sm:max-h-none sm:w-[min(440px,calc(100vw-2rem))] animate-fade-in-up"
          >
            {/* Panel header */}
            <div
              className="flex shrink-0 items-center justify-between border-b border-black/5 px-4 py-3 dark:border-white/10"
            >
              <div>
                <p className="text-[15px] font-extrabold text-black dark:text-white">{ignoreLocation ? "All Parking Spaces" : "Nearby Parking"}</p>
                <p className="text-[11px] font-semibold text-black/45 dark:text-white/45">{filteredSpaces.length} spaces found</p>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className="flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">Live</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNearbyList(false)}
                  className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition"
                  aria-label="Close parking list"
                  title="Close"
                >
                  <MdClose className="text-lg" />
                </button>
              </div>
            </div>

            {/* Scrollable cards or empty state */}
            {filteredSpaces.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center">
                <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-rose-500/10 text-rose-500">
                  <FaParking className="text-2xl" />
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-white">No parking spaces found</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Try zooming out or searching another area.</p>
                <button
                  type="button"
                  onClick={() => {
                    setIgnoreLocation(true);
                    setNearbyOrigin(null);
                    setShowHighRatedOnly(false);
                    setShowOffersOnly(false);
                    setShowAvailableOnly(false);
                    setShowPinkParkingOnly(false);
                    setSelectedParkingType('all');
                  }}
                  className="mt-3 rounded-full bg-slate-900 dark:bg-white dark:text-slate-900 px-4 py-2 text-xs font-bold text-white shadow hover:opacity-90 transition cursor-pointer"
                >
                  View All Parkings Everywhere
                </button>
              </div>
            ) : (
              <div
                className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
              {filteredSpaces.map((space) => {
                const spaceId = (space as any)._id
                  ? typeof (space as any)._id === 'object'
                    ? (space as any)._id.toString()
                    : ((space as any)._id as string)
                  : (space as any).id;
                const isSelected = selectedSpace
                  ? (((selectedSpace as any)._id
                    ? typeof (selectedSpace as any)._id === 'object'
                      ? (selectedSpace as any)._id.toString()
                      : (selectedSpace as any)._id
                    : (selectedSpace as any).id) === spaceId)
                  : false;

                const rating = Number((space as any).rating ?? (space as any).averageRating ?? 0);
                const discount = Number((space as any).discount ?? 0);
                const priceRows = getPriceRows(space);
                const vehicleSpots = getVehicleSpots(space);
                const amenities: string[] = Array.isArray((space as any).amenities) ? (space as any).amenities : [];
                const imgSrc = (space as any).images?.[0] || (space as any).photos?.[0];
                const isFull = Number((space as any).availableSpots ?? 1) === 0;
                const avail = (space as any).availableSpots;
                const total = (space as any).totalSpots ?? (space as any).total_slots;

                let spotsChip: { label: string; avail: number; total: number } | null = null;
                if (vehicleSpots && vehicleSpots.length > 0) {
                  spotsChip = vehicleSpots[marqueeVehicleIdx % vehicleSpots.length];
                }

                return (
                  <div
                    key={spaceId}
                    onClick={() => handleMarkerClick(space)}
                    className={`group cursor-pointer overflow-hidden rounded-[1.15rem] border bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl dark:bg-[#1f1f21] ${isSelected ? 'border-[#ff3b30] ring-4 ring-[#ff3b30]/15' : 'border-black/5 dark:border-white/10'
                      }`}
                  >
                    <div className="grid grid-cols-[104px_minmax(0,1fr)] sm:grid-cols-[128px_minmax(0,1fr)]">

                      {/* Image */}
                      <div className="relative min-h-[132px] overflow-hidden bg-[#f0eff8]">
                        {imgSrc ? (
                          <img src={imgSrc} alt={(space as any).title ?? ''} className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center bg-[#f0eff8]">
                            <FaParking className="text-3xl text-[#ff3b30]" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/28 via-transparent to-transparent" />
                        {discount > 0 && (
                          <div className="absolute left-2 top-2 rounded-full bg-[#ff3b30] px-2 py-1 text-[10px] font-extrabold leading-none text-white shadow-lg">
                            {Math.round(discount)}% off
                          </div>
                        )}
                        <div className="absolute top-2 right-2 flex flex-col gap-2">

                          {imgSrc && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openImageModal(space);
                              }}
                              className="grid h-8 w-8 place-items-center rounded-full bg-black/50 text-white transition hover:bg-black/70"
                              aria-label="Open image"
                            >
                              <MdZoomOutMap className="text-base" />
                            </button>
                          )}
                        </div>
                        {(((space as any).images?.length ?? 0) || ((space as any).photos?.length ?? 0)) > 1 && (
                          <div className="absolute bottom-2 right-2 rounded-full bg-black/50 px-2 py-1 text-[10px] font-semibold text-white">
                            {Math.max((space as any).images?.length ?? 0, (space as any).photos?.length ?? 0)} images
                          </div>
                        )}
                        {/* Availability dot */}
                        <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 text-[10px] font-bold text-black backdrop-blur">
                          <span className={`block h-2 w-2 rounded-full ${isFull ? 'bg-[#ff3b30]' : 'bg-emerald-500'}`} />
                          {isFull ? 'Full' : 'Open'}
                        </div>
                      </div>

                      {/* Content */}
                      <div className="min-w-0 p-3 sm:p-4">

                        {/* Title + Rating */}
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div className="min-w-0">
                            {(space as any).pinkParking && (
                              <span className="inline-flex items-center gap-1 rounded bg-pink-100 dark:bg-pink-900/30 px-2 py-0.5 text-[10px] font-black text-pink-700 dark:text-pink-300 mb-1.5 uppercase tracking-wide">
                                ♀ Pink Parking
                              </span>
                            )}
                            <p className="truncate text-[15px] font-extrabold leading-tight text-black dark:text-white">
                              {(space as any).title || (space as any).name || 'Parking Space'}
                            </p>
                            <div className="mt-1 flex min-w-0 items-center gap-1 text-[11px] font-semibold text-black/45 dark:text-white/45">
                              <MdLocationOn className="shrink-0 text-[#ff3b30]" />
                              <span className="truncate">
                                {(space as any).address?.street || (space as any).address?.city || (space as any).city || 'Nearby area'}
                                {(space as any).address?.zipCode ? `, ${(space as any).address.zipCode}` : ''}
                              </span>
                            </div>
                          </div>
                          {rating > 0 && (
                            <div className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2 py-1 text-[10px] font-extrabold text-white">
                              {rating.toFixed(1)}
                              <MdStar className="text-[10px]" />
                            </div>
                          )}
                        </div>

                        {/* Amenity chips */}
                        {amenities.length > 0 && (
                          <div className="mt-2 flex min-w-0 gap-1 overflow-hidden">
                            {amenities.slice(0, 2).map((a) => (
                              <span
                                key={a}
                                className="max-w-[92px] truncate rounded-full bg-[#f2f0ff] px-2 py-1 text-[10px] font-bold text-[#534AB7]"
                              >
                                {getAmenityLabel(a)}
                              </span>
                            ))}
                            {amenities.length > 2 && (
                              <span className="rounded-full bg-[#f2f0ff] px-2 py-1 text-[10px] font-bold text-[#534AB7]">
                                +{amenities.length - 2}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="mt-3 grid grid-cols-[1fr_70px] gap-2">
                          <div className="flex flex-col gap-2">
                            <div className="grid grid-cols-3 gap-2">
                              {priceRows.filter((r) => r.value).slice(0, 3).map((row) => (
                                <div
                                  key={row.label}
                                  className="rounded-xl border border-black/5 bg-[#f7f6fb] px-2.5 py-1.5 dark:border-white/10 dark:bg-white/[0.07]"
                                >
                                  <div className="text-[9px] font-bold text-black/42 dark:text-white/42">{row.label}</div>
                                  <div className="text-[12px] font-extrabold text-[#3C3489] dark:text-white">
                                    {String(row.value).replace('â‚¹', 'Rs ')}
                                    <span className="text-[9px] font-bold text-black/35 dark:text-white/35">{row.unit}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                            {(spotsChip || avail !== undefined) && (
                              <div className="inline-flex items-center rounded-xl bg-emerald-500/10 px-3 py-2 text-[12px] font-extrabold text-emerald-700 dark:text-emerald-200">
                                {spotsChip ? `${spotsChip.avail}/${spotsChip.total}` : `${avail ?? '?'}${total ? `/${total}` : ''}`}
                              </div>
                            )}
                          </div>
                          <div className="flex items-end justify-end sm:justify-center">
                            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-black/10 bg-white text-[#3C3489] transition hover:bg-[#f2f0ff] dark:border-white/10 dark:bg-white/10 dark:text-white">
                              <button
                                onClick={(e) => { e.stopPropagation(); handleDirectionsClick(space); }}
                                aria-label="Directions"
                                className="grid h-full w-full place-items-center"
                              >
                                <MdDirections className="text-lg" />
                              </button>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleBookNow(space); }}
                            disabled={isFull}
                            className="flex h-10 w-full items-center justify-center rounded-xl bg-[#171717] px-3 text-[12px] font-extrabold text-white transition hover:bg-[#ff3b30] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-black dark:hover:bg-[#ff3b30] dark:hover:text-white"
                          >
                            Book now
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════
          IMAGE MODAL — redesigned with red theme
          All state/callbacks unchanged: imageModal, closeImageModal,
          showPrevImage, showNextImage, setImageModal
      ════════════════════════════════════════════════════════════════ */}
        {imageModal && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6"
            onClick={closeImageModal}
          >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/80 backdrop-blur-md animate-fade-in" />

            {/* Modal shell */}
            <div
              className="relative z-10 flex w-full max-w-3xl flex-col overflow-hidden rounded-[2rem] bg-[#0f0f0f] shadow-[0_40px_120px_rgba(255,59,48,0.18)] animate-fade-in-up"
              style={{ maxHeight: '90vh' }}
              onClick={(e) => e.stopPropagation()}
            >

              {/* ── Red accent bar at very top ── */}
              <div className="h-1 w-full bg-gradient-to-r from-[#ff3b30] via-[#ff6b30] to-[#ff3b30] shrink-0" />

              {/* ── Header ── */}
              <div className="flex shrink-0 items-center gap-3 px-5 py-4">
                {/* Icon */}
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#ff3b30]/15">
                  <FaParking className="text-base text-[#ff3b30]" />
                </div>

                {/* Title + counter */}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-extrabold text-white leading-tight">
                    {imageModal.title}
                  </p>
                  <p className="text-[11px] font-semibold text-white/40 mt-0.5">
                    Photo {imageModal.index + 1} of {imageModal.images.length}
                  </p>
                </div>

                {/* Counter pill */}
                {imageModal.images.length > 1 && (
                  <div className="shrink-0 rounded-full bg-[#ff3b30]/15 border border-[#ff3b30]/30 px-3 py-1">
                    <span className="text-[11px] font-bold text-[#ff3b30]">
                      {imageModal.index + 1}/{imageModal.images.length}
                    </span>
                  </div>
                )}

                {/* Close */}
                <button
                  onClick={closeImageModal}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/8 text-white/60 transition hover:bg-[#ff3b30]/20 hover:text-[#ff3b30]"
                  aria-label="Close"
                >
                  <MdClose className="text-lg" />
                </button>
              </div>

              {/* ── Main image area ── */}
              <div className="relative flex-1 overflow-hidden bg-[#080808] min-h-0" style={{ minHeight: '300px', maxHeight: '58vh' }}>
                {/* Subtle red corner glow */}
                <div className="pointer-events-none absolute -top-20 -left-20 h-64 w-64 rounded-full bg-[#ff3b30]/8 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-20 -right-20 h-64 w-64 rounded-full bg-[#ff3b30]/6 blur-3xl" />

                <img
                  key={imageModal.images[imageModal.index]}
                  src={imageModal.images[imageModal.index]}
                  alt={`${imageModal.title} ${imageModal.index + 1}`}
                  className="h-full w-full object-contain p-4 animate-fade-in"
                />

                {/* Prev / Next arrow buttons */}
                {imageModal.images.length > 1 && (
                  <>
                    <button
                      onClick={showPrevImage}
                      className="absolute left-3 top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-2xl bg-black/60 border border-white/10 text-white backdrop-blur-sm transition hover:bg-[#ff3b30] hover:border-[#ff3b30] hover:shadow-[0_0_20px_rgba(255,59,48,0.4)] active:scale-95"
                      aria-label="Previous"
                    >
                      <MdChevronLeft className="text-2xl" />
                    </button>
                    <button
                      onClick={showNextImage}
                      className="absolute right-3 top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-2xl bg-black/60 border border-white/10 text-white backdrop-blur-sm transition hover:bg-[#ff3b30] hover:border-[#ff3b30] hover:shadow-[0_0_20px_rgba(255,59,48,0.4)] active:scale-95"
                      aria-label="Next"
                    >
                      <MdChevronRight className="text-2xl" />
                    </button>
                  </>
                )}

                {/* Dot indicators (for ≤ 8 images) */}
                {imageModal.images.length > 1 && imageModal.images.length <= 8 && (
                  <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
                    {imageModal.images.map((_, i) => (
                      <button
                        key={i}
                        onClick={() => setImageModal((p) => p ? { ...p, index: i } : p)}
                        className={`rounded-full transition-all duration-300 ${i === imageModal.index
                            ? 'w-5 h-2 bg-[#ff3b30]'
                            : 'w-2 h-2 bg-white/30 hover:bg-white/60'
                          }`}
                        aria-label={`Go to image ${i + 1}`}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* ── Thumbnail strip (only when > 1 image) ── */}
              {imageModal.images.length > 1 && (
                <div className="shrink-0 border-t border-white/5 bg-[#0a0a0a] px-4 py-3">
                  <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {imageModal.images.map((img, i) => (
                      <button
                        key={`${img}-${i}`}
                        onClick={() => setImageModal((p) => p ? { ...p, index: i } : p)}
                        className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all duration-200 hover:-translate-y-0.5 ${i === imageModal.index
                            ? 'border-[#ff3b30] shadow-[0_0_12px_rgba(255,59,48,0.5)]'
                            : 'border-transparent opacity-50 hover:opacity-80'
                          }`}
                        aria-label={`Thumbnail ${i + 1}`}
                      >
                        {/* Active top bar */}
                        {i === imageModal.index && (
                          <div className="absolute inset-x-0 top-0 h-0.5 bg-[#ff3b30] z-10" />
                        )}
                        <img src={img} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Footer: keyboard hint ── */}
              {imageModal.images.length > 1 && (
                <div className="shrink-0 px-5 py-2.5 bg-[#0f0f0f] border-t border-white/5">
                  <p className="text-center text-[10px] font-medium text-white/25 tracking-wide">
                    ← → arrow keys to navigate · ESC to close
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Directions Map App Selector Modal ── */}
      {directionsModalOpen && targetCoords && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center p-4"
             style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
             onClick={() => setDirectionsModalOpen(false)}>
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-100 dark:border-slate-800 animate-in fade-in slide-in-from-bottom-4 duration-200"
               onClick={e => e.stopPropagation()}>
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Choose Navigation App</h3>
              <p className="text-xs text-slate-500 mt-1 truncate">Directions to: {targetCoords.title}</p>
            </div>
            <div className="p-4 space-y-2">
              {/* Google Maps */}
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${targetCoords.lat},${targetCoords.lng}&travelmode=driving`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setDirectionsModalOpen(false)}
                className="flex items-center gap-3.5 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
                  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="currentColor">
                    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Google Maps</p>
                  <p className="text-xs text-slate-400">Open in Google Maps app or web</p>
                </div>
              </a>

              {/* Apple Maps */}
              {/iPad|iPhone|iPod|Mac/.test(navigator.userAgent) && (
                <a
                  href={`maps://maps.apple.com/?daddr=${targetCoords.lat},${targetCoords.lng}&dirflg=d`}
                  onClick={() => setDirectionsModalOpen(false)}
                  className="flex items-center gap-3.5 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 flex-shrink-0">
                    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m22 2-7 20-4-9-9-4Z" />
                      <path d="M22 2 11 13" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Apple Maps</p>
                    <p className="text-xs text-slate-400">Open in native Apple Maps app</p>
                  </div>
                </a>
              )}

              {/* Waze */}
              <a
                href={`https://waze.com/ul?ll=${targetCoords.lat},${targetCoords.lng}&navigate=yes`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setDirectionsModalOpen(false)}
                className="flex items-center gap-3.5 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-850 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
              >
                <div className="w-10 h-10 rounded-xl bg-cyan-100 dark:bg-cyan-900/40 flex items-center justify-center text-cyan-600 dark:text-cyan-400 flex-shrink-0">
                  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="currentColor">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 14.5c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5-.67 1.5-1.5 1.5-1.5-.67-1.5-1.5zm-5 0c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5-.67 1.5-1.5 1.5-1.5-.67-1.5-1.5zM12 6c2.76 0 5 2.24 5 5 0 2.13-1.33 3.93-3.2 4.63-.44.16-.8.49-1 .92-.37.79-1.17 1.3-2.1 1.3-1.15 0-2.11-.79-2.39-1.85-.06-.24-.22-.44-.45-.53A4.978 4.978 0 0 1 7 11c0-2.76 2.24-5 5-5z"/>
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">Waze</p>
                  <p className="text-xs text-slate-400">Navigate using Waze app</p>
                </div>
              </a>

              {/* In-App Route Tracker */}
              <button
                onClick={() => {
                  setDirectionsModalOpen(false);
                  handleDirections(targetCoords.space);
                }}
                className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 hover:bg-indigo-100/50 dark:hover:bg-indigo-950/40 transition text-left"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 flex-shrink-0">
                  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"/>
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                    <path d="M2 12h20"/>
                  </svg>
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-indigo-700 dark:text-indigo-300">In-App Route Tracker</p>
                  <p className="text-xs text-indigo-500/80">Display driving route on inside map</p>
                </div>
              </button>
            </div>
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-850 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setDirectionsModalOpen(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-350"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

        {/* ── Easy Parking Modal (Bottom Sheet / Popup) ── */}
        {showEasyParking && (
          <div
            className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 backdrop-blur-xs p-0 sm:pb-8 sm:px-4"
            onClick={() => setShowEasyParking(false)}
          >
            <div
              className="w-full max-w-md bg-white rounded-t-[32px] sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-100 p-6 pb-8 animate-in slide-in-from-bottom duration-300"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drag Handle */}
              <div className="w-12 h-1 bg-slate-200 rounded-full mx-auto mb-4" />

              <div className="mb-5">
                <h2 className="text-xl font-extrabold text-slate-900 leading-tight">Filter Parking</h2>
                <p className="text-xs font-semibold text-slate-400 mt-1">Select vehicle type and time</p>
              </div>

              {/* Vehicle Type Section */}
              <div className="mb-6">
                <p className="text-sm font-bold text-slate-800 mb-3">Vehicle Type</p>
                <div className="flex gap-2.5">
                  {[
                    { id: "all", label: "All", Icon: Car },
                    { id: "twoWheeler", label: "2 Wheeler", Icon: Motorbike },
                    { id: "fourWheeler", label: "4 Wheeler", Icon: CarFront },
                    { id: "heavyWheeler", label: "HV", Icon: Truck },
                  ].map((v) => {
                    const isSelected = easyVehicleType === v.id;
                    const IconComponent = v.Icon;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setEasyVehicleType(v.id)}
                        className={`flex-1 flex flex-col items-center justify-center p-3 rounded-2xl transition active:scale-[0.98] border ${
                          isSelected
                            ? "bg-[#3b328a] text-white border-[#3b328a]"
                            : "bg-[#f3f4f6] text-slate-600 border-transparent hover:bg-slate-100"
                        }`}
                      >
                        <span className="mb-1.5 flex items-center justify-center">
                          <IconComponent size={20} />
                        </span>
                        <span className="text-[10px] font-extrabold whitespace-nowrap">{v.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Slot Section */}
              <div className="mb-6">
                <p className="text-sm font-bold text-slate-800 mb-2">Time Slot</p>
                <div className="grid grid-cols-2 gap-4 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  <div className="text-left pl-[56px]">Date</div>
                  <div className="text-left pl-2">Time</div>
                </div>

                {/* From Input Row */}
                <div className="flex items-center gap-2 mb-3.5">
                  <span className="w-12 text-xs font-bold text-slate-500">From:</span>
                  <div className="flex-1 border border-slate-200 bg-slate-50/50 rounded-xl px-3 py-2 flex items-center">
                    <input
                      type="date"
                      min={getCurrentDateTimeRounded().split("T")[0]}
                      max={getMaxDateTime().split("T")[0]}
                      value={easyStartDate}
                      onChange={(e) => setEasyStartDate(e.target.value)}
                      className="bg-transparent text-xs font-bold text-slate-800 outline-none w-full"
                    />
                  </div>
                  <div className="flex-1 border border-slate-200 bg-slate-50/50 rounded-xl px-3 py-2 flex items-center">
                    <select
                      value={easyStartTimeVal}
                      onChange={(e) => setEasyStartTimeVal(e.target.value)}
                      className="bg-transparent text-xs font-bold text-slate-800 outline-none w-full"
                    >
                      <option value="">Select Time</option>
                      {Array.from({ length: 24 * 2 }).map((_, idx) => {
                        const hour = Math.floor(idx / 2);
                        const minute = idx % 2 === 0 ? "00" : "30";
                        const hh = hour.toString().padStart(2, "0");
                        const val = `${hh}:${minute}`;
                        return (
                          <option key={val} value={val}>
                            {val}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {/* To Input Row */}
                <div className="flex items-center gap-2">
                  <span className="w-12 text-xs font-bold text-slate-500">To:</span>
                  <div className="flex-1 border border-slate-200 bg-slate-50/50 rounded-xl px-3 py-2 flex items-center">
                    <input
                      type="date"
                      min={easyStartDate || getCurrentDateTimeRounded().split("T")[0]}
                      max={getMaxDateTime().split("T")[0]}
                      value={easyEndDate}
                      onChange={(e) => setEasyEndDate(e.target.value)}
                      className="bg-transparent text-xs font-bold text-slate-800 outline-none w-full"
                    />
                  </div>
                  <div className="flex-1 border border-slate-200 bg-slate-50/50 rounded-xl px-3 py-2 flex items-center">
                    <select
                      value={easyEndTimeVal}
                      onChange={(e) => setEasyEndTimeVal(e.target.value)}
                      className="bg-transparent text-xs font-bold text-slate-800 outline-none w-full"
                    >
                      <option value="">Select Time</option>
                      {Array.from({ length: 24 * 2 }).map((_, idx) => {
                        const hour = Math.floor(idx / 2);
                        const minute = idx % 2 === 0 ? "00" : "30";
                        const hh = hour.toString().padStart(2, "0");
                        const val = `${hh}:${minute}`;
                        return (
                          <option key={val} value={val}>
                            {val}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setShowEasyParking(false)}
                  className="flex-1 h-12 rounded-2xl border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold transition active:scale-[0.98]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyEasyFilters}
                  className="flex-[2] h-12 rounded-2xl bg-[#3b328a] hover:bg-[#2d2570] text-white text-xs font-black uppercase tracking-wider transition active:scale-[0.98] shadow-lg shadow-[#3b328a]/20"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Custom CSS */}
        <style>{`
        @keyframes gradient-x {
          0%, 100% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
        }
        @keyframes fade-in-down {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fade-in-up {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes fade-in-left {
          from { opacity: 0; transform: translateX(-20px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes fade-in-right {
          from { opacity: 0; transform: translateX(20px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scale-in {
          from { transform: scale(0); }
          to { transform: scale(1); }
        }

        .animate-gradient-x {
          animation: gradient-x 15s ease infinite;
          background-size: 200% 200%;
        }
        .animate-fade-in-down { animation: fade-in-down 0.6s ease-out; }
        .animate-fade-in-up { animation: fade-in-up 0.6s ease-out; }
        .animate-fade-in-left { animation: fade-in-left 0.6s ease-out; }
        .animate-fade-in-right { animation: fade-in-right 0.6s ease-out; }
        .animate-fade-in { animation: fade-in 0.8s ease-out; }
        .animate-scale-in { animation: scale-in 0.2s ease-out; }

        .slider-thumb::-webkit-slider-thumb {
          appearance: none;
          height: 24px; width: 24px; border-radius: 50%;
          background: linear-gradient(135deg, #171717, #ff3b30);
          cursor: pointer; border: 3px solid #ffffff;
          box-shadow: 0 4px 15px rgba(255, 59, 48, 0.38);
          transition: all 0.3s ease;
        }
        .slider-thumb::-webkit-slider-thumb:hover {
          transform: scale(1.1);
          box-shadow: 0 6px 20px rgba(255, 59, 48, 0.48);
        }
        .slider-thumb::-moz-range-thumb {
          height: 24px; width: 24px; border-radius: 50%;
          background: linear-gradient(135deg, #171717, #ff3b30);
          cursor: pointer; border: 3px solid #ffffff;
          box-shadow: 0 4px 15px rgba(255, 59, 48, 0.38);
          transition: all 0.3s ease;
        }
        .slider-thumb::-moz-range-thumb:hover {
          transform: scale(1.1);
          box-shadow: 0 6px 20px rgba(255, 59, 48, 0.48);
        }
      `}</style>
      </div>
    </>
  );
}

// Debounce utility
function debounce<T extends (...args: any[]) => any>(func: T, wait: number): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout;
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}
