import { useEffect, useState } from 'react';
import Map, { Marker, Popup } from 'react-map-gl';
import { useNavigate } from 'react-router-dom';
import 'mapbox-gl/dist/mapbox-gl.css';
import { FaLocationArrow, FaParking } from 'react-icons/fa';
import { MdDirectionsCar, MdLocationOn, MdMyLocation } from 'react-icons/md';
import SEO from '../SEO';
import { parkingService } from '../../services/parking.service';
import LoadingScreen from '../../pages/LoadingScreen';
import { useSocket } from '../../context/SocketContext';
import { ParkingSpace } from '../../types/parking';

type ParkingLike = ParkingSpace & {
  title?: string;
  address?: {
    city?: string;
    street?: string;
  };
  status?: string;
  isOnline?: boolean;
  rating?: number;
  pricePerHour?: number;
  price?: number;
};

const DEFAULT_VIEWPORT = {
  latitude: 28.6139,
  longitude: 77.209,
  zoom: 11,
};

function hasValidCoordinates(space: ParkingLike) {
  const coords = space?.location?.coordinates;
  return Array.isArray(coords) && coords.length >= 2 && Number.isFinite(coords[0]) && Number.isFinite(coords[1]);
}

function isVisibleSpace(space: ParkingLike) {
  const status = String(space?.status || '').toLowerCase();
  const isOnline = typeof space?.isOnline === 'boolean' ? space.isOnline : true;
  const isApproved = !status || ['submitted', 'approved', 'active'].includes(status);
  return isApproved && isOnline && hasValidCoordinates(space);
}

function getSpaceTitle(space: ParkingLike) {
  return space.title || space.name || 'Parking Space';
}

function getSpaceAddress(space: ParkingLike) {
  return space.address?.street || space.address?.city || 'Nearby location';
}

function getSpacePrice(space: ParkingLike) {
  return Number(space.priceParking ?? space.pricePerHour ?? space.price ?? 0);
}

export default function FindParking() {
  const navigate = useNavigate();
  const socket = useSocket();
  const [loading, setLoading] = useState(true);
  const [spaces, setSpaces] = useState<ParkingLike[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<ParkingLike | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [statusText, setStatusText] = useState('Showing all visible parking spaces');
  const [viewport, setViewport] = useState(DEFAULT_VIEWPORT);

  const loadSpaces = async (lat?: number, lng?: number) => {
    try {
      setLoading(true);
      const data = lat != null && lng != null
        ? await parkingService.getNearbySpaces(lat, lng)
        : await parkingService.getAllSpaces();

      const nextSpaces = (data || []).filter(isVisibleSpace);
      setSpaces(nextSpaces);

      if (!selectedSpace && nextSpaces.length > 0) {
        const first = nextSpaces[0];
        setSelectedSpace(first);
        setViewport({
          latitude: first.location.coordinates[1],
          longitude: first.location.coordinates[0],
          zoom: lat != null && lng != null ? 13 : 11,
        });
      }
    } catch (error) {
      console.error('Failed to fetch parking spaces', error);
      setSpaces([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSpaces();
  }, []);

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

  const focusSpace = (space: ParkingLike) => {
    setSelectedSpace(space);
    setViewport({
      latitude: space.location.coordinates[1],
      longitude: space.location.coordinates[0],
      zoom: 14,
    });
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setStatusText('Location is not supported on this device');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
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
        setStatusText('Showing nearby parking from your current location');
        await loadSpaces(coords.lat, coords.lng);
      },
      () => {
        setStatusText('Could not access your location. Showing all parking instead.');
        loadSpaces();
      }
    );
  };

  return (
    <>
      <SEO
        title="Find Parking Near You | ParkYourVehicles"
        description="Browse visible parking spaces near you on an interactive map and open the best option in seconds."
        url="https://parking.slogsolutions.com/find"
      />

      <div className="min-h-screen bg-[#f5f3ee] text-[#171717]">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-[2rem] border border-black/5 bg-white shadow-[0_24px_80px_rgba(23,23,23,0.08)]">
            <div className="bg-[#171717] px-6 py-8 text-white">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs font-bold uppercase tracking-[0.24em] text-white/55">Find Parking</p>
                  <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Live parking view with map and quick booking</h1>
                  <p className="mt-3 text-sm font-medium leading-6 text-white/72">
                    This page now uses the same visible parking rules as the main experience, so approved and online spaces appear clearly on both the map and the list.
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <button
                    onClick={useCurrentLocation}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#ff3b30] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#e23227]"
                  >
                    <MdMyLocation className="text-lg" />
                    Use Current Location
                  </button>
                  <button
                    onClick={() => {
                      setStatusText('Showing all visible parking spaces');
                      loadSpaces();
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/8 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-white/14"
                  >
                    <FaParking className="text-sm" />
                    Show All Parking
                  </button>
                </div>
              </div>
            </div>

            <div className="grid gap-0 lg:grid-cols-[minmax(320px,420px)_1fr]">
              <div className="border-b border-black/6 bg-[#fcfaf6] lg:border-b-0 lg:border-r">
                <div className="border-b border-black/6 px-5 py-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-black text-[#171717]">{spaces.length} parking spaces visible</p>
                      <p className="mt-1 text-xs font-semibold text-black/55">{statusText}</p>
                    </div>
                    {userLocation && (
                      <div className="rounded-full bg-[#ffede9] px-3 py-1 text-[11px] font-bold text-[#d9342b]">
                        Nearby mode
                      </div>
                    )}
                  </div>
                </div>

                <div className="max-h-[70vh] overflow-y-auto p-4">
                  {loading ? (
                    <LoadingScreen />
                  ) : spaces.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-black/10 bg-white p-8 text-center">
                      <p className="text-lg font-black text-[#171717]">No parking spaces found</p>
                      <p className="mt-2 text-sm font-medium text-black/55">
                        Try current location again or switch back to all visible parking.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {spaces.map((space) => {
                        const isSelected = selectedSpace?._id === space._id;
                        const available = Number(space.availableSpots ?? 0);
                        const total = Number(space.totalSpots ?? 0);
                        const price = getSpacePrice(space);

                        return (
                          <button
                            key={space._id}
                            onClick={() => focusSpace(space)}
                            className={`w-full rounded-[1.5rem] border p-4 text-left transition ${
                              isSelected
                                ? 'border-[#ff3b30] bg-[#fff4f1] shadow-[0_16px_40px_rgba(255,59,48,0.12)]'
                                : 'border-black/6 bg-white hover:-translate-y-0.5 hover:shadow-[0_16px_32px_rgba(23,23,23,0.08)]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <p className="truncate text-base font-black text-[#171717]">{getSpaceTitle(space)}</p>
                                  {space.fastagEnabled && (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[9px] font-black text-emerald-800 uppercase tracking-wider scale-95 shrink-0 origin-left">
                                      FASTag
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1 flex items-center gap-1 text-xs font-semibold text-black/55">
                                  <MdLocationOn className="shrink-0 text-[#ff3b30]" />
                                  <span className="truncate">{getSpaceAddress(space)}</span>
                                </div>
                              </div>
                              <div className="rounded-full bg-[#171717] px-3 py-1 text-[11px] font-bold text-white shrink-0">
                                {available}/{total || '?'} free
                              </div>
                            </div>

                            <div className="mt-4 flex items-center justify-between gap-3">
                              <div className="grid grid-cols-2 gap-2">
                                <div className="rounded-2xl bg-[#f6f3ee] px-3 py-2">
                                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-black/40">Price</div>
                                  <div className="mt-1 text-sm font-black text-[#171717]">
                                    {price > 0 ? `Rs ${price}` : 'Check rate'}
                                  </div>
                                </div>
                                <div className="rounded-2xl bg-[#f6f3ee] px-3 py-2">
                                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-black/40">Status</div>
                                  <div className="mt-1 text-sm font-black text-emerald-600">
                                    {available > 0 ? 'Available' : 'Full'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-col gap-2">
                                <button
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    focusSpace(space);
                                  }}
                                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-3 py-2 text-xs font-bold text-[#171717] transition hover:bg-[#f6f3ee]"
                                >
                                  <FaLocationArrow className="text-[11px]" />
                                  View
                                </button>
                                <button
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    navigate(`/parking-details/${space._id}`);
                                  }}
                                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#171717] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#ff3b30]"
                                >
                                  <MdDirectionsCar className="text-sm" />
                                  Open
                                </button>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="relative min-h-[70vh] bg-[#e9e4dc]">
                <Map
                  latitude={viewport.latitude}
                  longitude={viewport.longitude}
                  zoom={viewport.zoom}
                  onMove={(event) => setViewport(event.viewState)}
                  mapboxAccessToken={import.meta.env.VITE_MAPBOX_TOKEN || ''}
                  mapStyle="mapbox://styles/mapbox/streets-v11"
                  style={{ width: '100%', height: '100%' }}
                >
                  {spaces.map((space) => (
                    <Marker
                      key={space._id}
                      latitude={space.location.coordinates[1]}
                      longitude={space.location.coordinates[0]}
                      anchor="bottom"
                      onClick={(event) => {
                        event.originalEvent.stopPropagation();
                        focusSpace(space);
                      }}
                    >
                      <div
                        className={`grid h-11 w-11 place-items-center rounded-2xl border-2 shadow-lg transition ${
                          selectedSpace?._id === space._id
                            ? 'border-[#ff3b30] bg-[#ff3b30] text-white'
                            : 'border-white bg-[#171717] text-white'
                        }`}
                      >
                        <FaParking className="text-base" />
                      </div>
                    </Marker>
                  ))}

                  {selectedSpace && (
                    <Popup
                      latitude={selectedSpace.location.coordinates[1]}
                      longitude={selectedSpace.location.coordinates[0]}
                      anchor="top"
                      closeButton={false}
                      closeOnClick={false}
                      offset={22}
                      onClose={() => setSelectedSpace(null)}
                    >
                      <div className="min-w-[220px] p-1">
                        <p className="text-sm font-black text-[#171717]">{getSpaceTitle(selectedSpace)}</p>
                        <p className="mt-1 text-xs font-medium text-black/65">{getSpaceAddress(selectedSpace)}</p>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-black/35">Available</p>
                            <p className="text-sm font-black text-emerald-600">
                              {selectedSpace.availableSpots}/{selectedSpace.totalSpots || '?'}
                            </p>
                          </div>
                          <button
                            onClick={() => navigate(`/parking-details/${selectedSpace._id}`)}
                            className="rounded-xl bg-[#171717] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#ff3b30]"
                          >
                            Open details
                          </button>
                        </div>
                      </div>
                    </Popup>
                  )}
                </Map>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
