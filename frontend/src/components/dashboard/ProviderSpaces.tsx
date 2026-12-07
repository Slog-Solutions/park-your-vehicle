import React, { useEffect, useState } from 'react';
import axios from 'axios';
import LoadingScreen from '../../pages/LoadingScreen';
import parkingService from '../../services/parking.service';
import SlotManagementModal from './SlotManagementModal';
import ReserveManagementModal from './ReserveManagementModal';
import DatePricingModal from './DatePricingModal';
import {
  MapPin,
  Star,
  StarHalf,
  DollarSign,
  Clock,
  Shield,
  ShieldCheck,
  Car,
  Wifi,
  Power,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Layers3,
  Settings,
  X,
  Plus,
  Sparkles,
  Edit3,
  Calendar,
} from 'lucide-react';
import { SpaceEditModal } from '../../card/admin/UserCard';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import AgreementDialog from './AgreementDialog';

interface Location {
  _id: string;
  title: string;
  latitude: number;
  longitude: number;
  address: string;
  addressText?: string;
  description: string;
  pricePerHour: number;
  priceParking: number;
  amenities: string[];
  rating: number;
  ratingCount?: number;
  totalSpots: number;
  availableSpots: number;
  walkInReservePercent?: number;
  effectiveReservePercent?: number;
  reservedSpots?: number;
  availableSpotsForWalkIn?: number;
  vehicleSpots?: {
    twoWheeler?: number;
    fourWheeler?: number;
    heavyWheeler?: number;
  };
  status: string;
  isOnline: boolean;
  pricingOverrides?: any[];
  availableVehicleSpots?: {
    twoWheeler?: number;
    fourWheeler?: number;
    heavyWheeler?: number;
  };
  reservedVehicleSpots?: {
    twoWheeler?: number;
    fourWheeler?: number;
    heavyWheeler?: number;
  };
  pricing?: any;
}

interface Review {
  _id: string;
  score: number;
  comment: string;
  fromUser?: {
    name?: string;
    email?: string;
  };
  createdAt?: string;
}

interface ProviderLocationsProps {
  /** Opens the register-parking form; button is hidden when omitted/false. */
  onRegister?: () => void;
  canRegister?: boolean;
}

const ProviderLocations: React.FC<ProviderLocationsProps> = ({ onRegister, canRegister = true }) => {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedSpace, setSelectedSpace] = useState<Location | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [slotModalSpace, setSlotModalSpace] = useState<Location | null>(null);
  const [reserveModalSpace, setReserveModalSpace] = useState<Location | null>(null);
  const [datePricingSpace, setDatePricingSpace] = useState<Location | null>(null);
  const [editSpace, setEditSpace] = useState<Location | null>(null);
  const [agreementSpace, setAgreementSpace] = useState<Location | null>(null);

  useEffect(() => {
    const fetchLocations = async () => {
      try {
        setLoading(true);
        const response = await axios.get(
          `${import.meta.env.VITE_BASE_URL}/api/parking/my-spaces`,
          {
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${localStorage.getItem('token')}`,
            },
          }
        );

        const mapped: Location[] = (response.data || []).map((item: any) => {
          const coords = Array.isArray(item?.location?.coordinates)
            ? item.location.coordinates
            : [0, 0];

          const addr = item?.address || {};

          const addressStr = [
            addr.street,
            addr.city,
            addr.state,
            addr.zipCode,
            addr.country,
          ]
            .filter(Boolean)
            .join(', ');

          return {
            ...item,
            latitude: Number(coords[1] ?? 0),
            longitude: Number(coords[0] ?? 0),
            address: {
              street: addr.street || '',
              city: addr.city || '',
              state: addr.state || '',
              zipCode: addr.zipCode || '',
              country: addr.country || '',
            },
            addressText: addressStr || '—',
            pricePerHour: Number(item.pricePerHour ?? 0),
            priceParking: Number(item.priceParking ?? 0),
            totalSpots: Number(item.totalSpots ?? 0),
            availableSpots: Number(item.availableSpots ?? item.totalSpots ?? 0),
            walkInReservePercent: Number(item.walkInReservePercent ?? item.effectiveReservePercent ?? 10),
            effectiveReservePercent: Number(item.effectiveReservePercent ?? item.walkInReservePercent ?? 10),
            reservedSpots: Number(item.reservedSpots ?? 0),
            availableSpotsForWalkIn: Number(item.availableSpotsForWalkIn ?? 0),
            vehicleSpots: item.vehicleSpots || null,
            availableVehicleSpots: item.availableVehicleSpots || null,
            reservedVehicleSpots: item.reservedVehicleSpots || null,
            pricingOverrides: item.pricingOverrides || [],
            pricing: item.pricing || null,
            rating: Number(item.rating ?? 0),
            amenities: Array.isArray(item.amenities) ? item.amenities : [],
            status: item.status || 'pending',
            isOnline: Boolean(item.isOnline),
          };
        });

        setLocations(mapped);

        if (mapped.length > 0) {
          const ratingPromises = mapped.map(async (loc) => {
            try {
              const r = await axios.get(
                `${import.meta.env.VITE_BASE_URL}/api/ratings/parking/${loc._id}`,
                {
                  headers: {
                    Accept: 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('token')}`,
                  },
                }
              );
              const stats = r.data?.stats;
              if (stats && typeof stats.avg === 'number') {
                return { id: loc._id, avg: stats.avg, count: stats.count ?? 0 };
              }
              const ratingsArray: any[] = Array.isArray(r.data)
                ? r.data
                : r.data?.ratings || [];
              if (!ratingsArray || ratingsArray.length === 0) {
                return { id: loc._id, avg: Number(loc.rating ?? 0), count: 0 };
              }
              const sum = ratingsArray.reduce((s, it) => s + (Number(it.score) || 0), 0);
              const avg = sum / ratingsArray.length;
              return { id: loc._id, avg, count: ratingsArray.length };
            } catch {
              return { id: loc._id, avg: Number(loc.rating ?? 0), count: 0 };
            }
          });

          const ratingsResults = await Promise.all(ratingPromises);

          setLocations((prev) =>
            prev.map((loc) => {
              const rr = ratingsResults.find((x) => x.id === loc._id);
              if (!rr) return loc;
              const roundedAvg = Math.round((rr.avg ?? 0) * 2) / 2;
              return { ...loc, rating: roundedAvg, ratingCount: rr.count };
            })
          );
        }
      } catch (err) {
        console.error('Error fetching locations:', err);
        setLocations([]);
      } finally {
        setLoading(false);
      }
    };

    fetchLocations();
  }, []);

  const handleToggleOnline = async (id: string, current: boolean) => {
    const desired = !current;
    setLocations((prev) =>
      prev.map((loc) => (loc._id === id ? { ...loc, isOnline: desired } : loc))
    );

    try {
      const updated = await parkingService.toggleOnline(id, desired);
      const serverValue =
        typeof updated?.isOnline === 'boolean'
          ? updated.isOnline
          : typeof updated?.parkingSpace?.isOnline === 'boolean'
          ? updated.parkingSpace.isOnline
          : desired;

      setLocations((prev) =>
        prev.map((loc) => (loc._id === id ? { ...loc, isOnline: serverValue } : loc))
      );
    } catch {
      alert('Could not update online status');
      setLocations((prev) =>
        prev.map((loc) => (loc._id === id ? { ...loc, isOnline: current } : loc))
      );
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this space?')) return;
    try {
      await parkingService.deleteSpace(id);
      setLocations((prev) => prev.filter((loc) => loc._id !== id));
    } catch {
      alert('Could not delete space');
    }
  };

  const getAmenityIcon = (amenity: string) => {
    const amenityLower = amenity.toLowerCase();
    if (amenityLower.includes('covered') || amenityLower.includes('roof'))
      return <Shield className="h-3.5 w-3.5" />;
    if (amenityLower.includes('security')) return <Shield className="h-3.5 w-3.5" />;
    if (amenityLower.includes('wifi')) return <Wifi className="h-3.5 w-3.5" />;
    if (amenityLower.includes('ev') || amenityLower.includes('charging'))
      return <Power className="h-3.5 w-3.5" />;
    return <Car className="h-3.5 w-3.5" />;
  };

  const renderStars = (avg: number, count?: number) => {
    const safeAvg = Number.isFinite(avg) ? avg : 0;
    const rounded = Math.round(safeAvg * 2) / 2;
    const fullStars = Math.floor(rounded);
    const hasHalf = rounded - fullStars >= 0.5;
    const stars = [];

    for (let i = 0; i < fullStars; i++)
      stars.push(
        <Star key={`f-${i}`} className="h-4 w-4 text-amber-400 fill-amber-400 mr-0.5 inline-block" />
      );
    if (hasHalf)
      stars.push(
        <StarHalf key="half" className="h-4 w-4 text-amber-400 fill-amber-400 mr-0.5 inline-block" />
      );
    const emptyCount = 5 - fullStars - (hasHalf ? 1 : 0);
    for (let i = 0; i < emptyCount; i++)
      stars.push(<Star key={`e-${i}`} className="h-4 w-4 text-slate-300 dark:text-slate-700 mr-0.5 inline-block" />);

    return (
      <div className="flex items-center space-x-1.5">
        <div className="flex items-center">{stars}</div>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {safeAvg ? rounded.toFixed(1) : '0.0'} {count ? `(${count})` : ''}
        </span>
      </div>
    );
  };

  const openReviewsModal = async (space: Location) => {
    setSelectedSpace(space);
    setReviews([]);
    setReviewsLoading(true);
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_BASE_URL}/api/ratings/parking/${space._id}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
        }
      );
      setReviews(Array.isArray(res.data?.ratings) ? res.data.ratings : []);
    } catch (err) {
      console.error('Failed to fetch reviews:', err);
      setReviews([]);
    } finally {
      setReviewsLoading(false);
    }
  };

  const closeModal = () => {
    setSelectedSpace(null);
    setReviews([]);
  };

  const handleSlotModalOpen = (space: Location) => {
    setSlotModalSpace(space);
  };

  const handleSlotModalClose = () => {
    setSlotModalSpace(null);
  };

  const handleSlotUpdate = (updatedSpace: Location) => {
    setLocations((prev) =>
      prev.map((loc) => (loc._id === updatedSpace._id ? { ...loc, ...updatedSpace } : loc))
    );
  };

  const handleReserveModalOpen = (space: Location) => {
    setReserveModalSpace(space);
  };

  const handleReserveModalClose = () => {
    setReserveModalSpace(null);
  };

  const handleReserveUpdate = (updatedSpace: any) => {
    setLocations((prev) =>
      prev.map((loc) => (loc._id === updatedSpace._id ? { ...loc, ...updatedSpace } : loc))
    );
  };

  const handleDatePricingOpen = (space: Location) => {
    setDatePricingSpace(space);
  };

  const handleDatePricingClose = () => {
    setDatePricingSpace(null);
  };

  const handleDatePricingUpdate = (updatedSpace: any) => {
    setLocations((prev) =>
      prev.map((loc) => (loc._id === updatedSpace._id ? { ...loc, ...updatedSpace } : loc))
    );
  };

  const handleEditOpen = (space: Location) => {
    setEditSpace(space);
  };

  const handleEditClose = () => {
    setEditSpace(null);
  };

  const handleEditSave = async () => {
    const res = await axios.get(
      `${import.meta.env.VITE_BASE_URL}/api/parking/my-spaces`,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      }
    );
    setLocations(res.data);
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-64px)] flex items-center justify-center">
        <LoadingScreen />
      </div>
    );
  }

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 glass-panel rounded-3xl p-6 shadow-xl">
        <div>
          <Badge variant="purple" className="mb-2">Space Portfolio</Badge>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Registered Parking Spaces
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
            Manage slots, pricing options, live availability & user reviews
          </p>
        </div>
        {canRegister && onRegister && (
          <button
            onClick={onRegister}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-md transition-colors"
          >
            <span className="text-xl leading-none">+</span> Register new parking
          </button>
        )}
      </div>

      {locations.length === 0 ? (
        <Card variant="glass" className="text-center py-16">
          <Car className="h-16 w-16 text-rose-500/60 mx-auto mb-4 animate-bounce" />
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">No parking spaces added yet</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Get started by adding your first parking location to receive reservations.
          </p>
          {canRegister && onRegister && (
            <button
              onClick={onRegister}
              className="mt-5 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-md transition-colors"
            >
              <span className="text-xl leading-none">+</span> Register your first parking
            </button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {locations.map((location) => (
            <Card key={location._id} variant="glass" className="flex flex-col justify-between group">
              <div>
                {/* Status & Header */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-extrabold text-slate-900 dark:text-white text-lg line-clamp-1 group-hover:text-rose-500 transition-colors">
                      {location.title}
                    </h3>
                    <div className="mt-1 flex items-center space-x-2">
                      {renderStars(location.rating ?? 0, location.ratingCount)}
                      <button
                        onClick={() => openReviewsModal(location)}
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        Reviews
                      </button>
                    </div>
                  </div>
                  <Badge variant={location.status === 'pending' ? 'warning' : 'success'}>
                    {location.status}
                  </Badge>
                </div>

                {/* Address */}
                <div className="flex items-start mb-3 text-xs text-slate-600 dark:text-slate-300 font-medium">
                  <MapPin className="h-4 w-4 text-rose-500 mt-0.5 mr-2 flex-shrink-0" />
                  <p className="line-clamp-2">{location.addressText}</p>
                </div>

                {location.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 line-clamp-2 italic">
                    "{location.description}"
                  </p>
                )}

                {/* Pricing Grid */}
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-300">
                    <div className="flex items-center text-[10px] font-bold uppercase tracking-wider mb-1">
                      <DollarSign className="h-3.5 w-3.5 mr-1 text-sky-500" />
                      Regular Rate
                    </div>
                    <p className="text-base font-black text-slate-900 dark:text-white">
                      ₹{location.priceParking}<span className="text-xs font-semibold text-slate-400">/hr</span>
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300">
                    <div className="flex items-center text-[10px] font-bold uppercase tracking-wider mb-1">
                      <Clock className="h-3.5 w-3.5 mr-1 text-amber-500" />
                      Overtime Rate
                    </div>
                    <p className="text-base font-black text-slate-900 dark:text-white">
                      ₹{location.pricePerHour}<span className="text-xs font-semibold text-slate-400">/hr</span>
                    </p>
                  </div>
                </div>

                {/* Slot Capacity & Quota Breakdown */}
                <div className="mb-4 p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      <Layers3 className="h-4 w-4 mr-2 text-rose-500" />
                      Total Hosted Slots
                    </div>
                    <span className="text-base font-black text-slate-900 dark:text-white">
                      {location.totalSpots} spots
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-200/40 dark:border-slate-800/40 grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                      <span className="text-[10px] font-bold uppercase tracking-wider block">Available Slots</span>
                      <span className="text-sm font-extrabold">{location.availableSpots} spots</span>
                      <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-medium block mt-0.5">Online & Walk-In</span>
                    </div>
                    <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-300">
                      <span className="text-[10px] font-bold uppercase tracking-wider block">Reserved Slots</span>
                      <span className="text-sm font-extrabold">
                        {location.reservedSpots || Math.max(1, Math.ceil(location.totalSpots * ((location.walkInReservePercent || 10) / 100)))} spots
                      </span>
                      <span className="text-[9px] text-indigo-600 dark:text-indigo-400 font-medium block mt-0.5">({location.walkInReservePercent || 10}% Quota)</span>
                    </div>
                  </div>

                  {/* Vehicle breakdown */}
                  {location.vehicleSpots && (
                    <div className="pt-2 border-t border-slate-200/40 dark:border-slate-800/40 grid grid-cols-3 gap-1.5 text-center text-xs">
                      <div className="p-1.5 rounded-lg bg-white/60 dark:bg-slate-800/60">
                        <span className="text-[10px] text-slate-400 font-semibold block">2-Wheeler ({location.vehicleSpots.twoWheeler ?? 0})</span>
                        <span className="text-xs font-extrabold text-slate-800 dark:text-white block">
                          {location.availableVehicleSpots?.twoWheeler ?? location.vehicleSpots.twoWheeler ?? 0} avail
                        </span>
                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium block">
                          {location.reservedVehicleSpots?.twoWheeler ?? 0} reserved
                        </span>
                      </div>
                      <div className="p-1.5 rounded-lg bg-white/60 dark:bg-slate-800/60">
                        <span className="text-[10px] text-slate-400 font-semibold block">4-Wheeler ({location.vehicleSpots.fourWheeler ?? 0})</span>
                        <span className="text-xs font-extrabold text-slate-800 dark:text-white block">
                          {location.availableVehicleSpots?.fourWheeler ?? location.vehicleSpots.fourWheeler ?? 0} avail
                        </span>
                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium block">
                          {location.reservedVehicleSpots?.fourWheeler ?? 0} reserved
                        </span>
                      </div>
                      <div className="p-1.5 rounded-lg bg-white/60 dark:bg-slate-800/60">
                        <span className="text-[10px] text-slate-400 font-semibold block">Heavy ({location.vehicleSpots.heavyWheeler ?? 0})</span>
                        <span className="text-xs font-extrabold text-slate-800 dark:text-white block">
                          {location.availableVehicleSpots?.heavyWheeler ?? location.vehicleSpots.heavyWheeler ?? 0} avail
                        </span>
                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium block">
                          {location.reservedVehicleSpots?.heavyWheeler ?? 0} reserved
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Active Day-wise Pricing indicator */}
                  {Array.isArray(location.pricingOverrides) && location.pricingOverrides.length > 0 && (
                    <div className="pt-1 flex items-center justify-between text-[11px] text-sky-600 dark:text-sky-400 font-bold">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {location.pricingOverrides.length} Day-Wise Price Override{location.pricingOverrides.length > 1 ? 's' : ''} Active
                      </span>
                    </div>
                  )}
                </div>

                {/* Amenities */}
                {location.amenities && location.amenities.length > 0 && (
                  <div className="mb-4">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Amenities</p>
                    <div className="flex flex-wrap gap-1.5">
                      {location.amenities.map((amenity, index) => (
                        <span
                          key={index}
                          className="inline-flex items-center px-2.5 py-1 rounded-xl bg-white/70 dark:bg-slate-800/70 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60"
                        >
                          <span className="mr-1 text-rose-500">{getAmenityIcon(amenity)}</span>
                          {amenity}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-200/60 dark:border-slate-800/80 flex items-center justify-between gap-2">
                <div className="flex items-center space-x-2 flex-wrap gap-y-1.5">
                  <button
                    onClick={() => handleToggleOnline(location._id, location.isOnline)}
                    className={`flex items-center px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      location.isOnline
                        ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30'
                        : 'bg-slate-200/60 dark:bg-slate-800/60 text-slate-500 border border-slate-300/60 dark:border-slate-700/60'
                    }`}
                  >
                    {location.isOnline ? <ToggleRight className="h-4 w-4 mr-1 text-emerald-500" /> : <ToggleLeft className="h-4 w-4 mr-1" />}
                    {location.isOnline ? 'Online' : 'Offline'}
                  </button>

                  <Button size="sm" variant="glass" onClick={() => handleDatePricingOpen(location)}>
                    <Calendar className="h-3.5 w-3.5 mr-1 text-sky-500" /> Day Price
                  </Button>

                  <Button size="sm" variant="glass" onClick={() => handleSlotModalOpen(location)}>
                    <Settings className="h-3.5 w-3.5 mr-1 text-indigo-500" /> Slots
                  </Button>

                  <Button size="sm" variant="glass" onClick={() => handleReserveModalOpen(location)}>
                    <ShieldCheck className="h-3.5 w-3.5 mr-1 text-emerald-500" /> Reserve
                  </Button>

                  <Button size="sm" variant="glass" onClick={() => handleEditOpen(location)}>
                    <Edit3 className="h-3.5 w-3.5 mr-1 text-amber-500" /> Edit
                  </Button>

                  <Button size="sm" variant="glass" onClick={() => setAgreementSpace(location)}>
                    <Shield className="h-3.5 w-3.5 mr-1 text-teal-500" /> Agreement
                  </Button>
                </div>

                <button
                  onClick={() => handleDelete(location._id)}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors"
                  title="Delete Space"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Reviews Dialog */}
      <Dialog isOpen={Boolean(selectedSpace)} onClose={closeModal} title={`Reviews - ${selectedSpace?.title}`}>
        {reviewsLoading ? (
          <div className="text-center text-slate-400 py-8 text-sm">Loading user reviews...</div>
        ) : reviews.length === 0 ? (
          <div className="text-center text-slate-400 py-8 text-sm">No reviews submitted for this space yet.</div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {reviews.map((rev) => (
              <div key={rev._id} className="p-4 rounded-2xl glass-card border border-slate-200/50 dark:border-slate-800/50">
                <div className="flex justify-between items-center mb-1.5">
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    {rev.fromUser?.name || 'Verified Driver'}
                  </span>
                  {renderStars(rev.score)}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{rev.comment || '—'}</p>
                <p className="text-[10px] font-semibold text-slate-400 mt-2">
                  {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString() : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </Dialog>

      {/* Slot Management Modal */}
      {slotModalSpace && (
        <SlotManagementModal
          space={slotModalSpace}
          onClose={handleSlotModalClose}
          onUpdate={handleSlotUpdate}
        />
      )}

      {/* Reserve Management Modal */}
      {reserveModalSpace && (
        <ReserveManagementModal
          space={reserveModalSpace}
          onClose={handleReserveModalClose}
          onUpdate={handleReserveUpdate}
        />
      )}

      {/* Edit Space Modal */}
      {editSpace && (
        <SpaceEditModal
          space={editSpace}
          onClose={handleEditClose}
          onSave={handleEditSave}
        />
      )}

      <AgreementDialog
        spaceId={agreementSpace?._id ?? null}
        spaceTitle={agreementSpace?.title}
        onClose={() => setAgreementSpace(null)}
      />

      {/* Day-Wise Pricing Modal */}
      {datePricingSpace && (
        <DatePricingModal
          space={datePricingSpace}
          onClose={handleDatePricingClose}
          onUpdate={handleDatePricingUpdate}
        />
      )}
    </div>
  );
};

export default ProviderLocations;
