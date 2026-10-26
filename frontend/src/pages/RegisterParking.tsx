// // frontend/src/pages/registrationsparking.tsx
// // No changes needed here, as the frontend already sends FormData with 'photos' correctly.
// // The backend will handle uploading to Cloudinary and return the URLs.
// // If images weren't showing before, ensure your dashboard components use space.photos[0] as the image src (as per initial fix).
// // Paste this as-is if you want, but it's the same as provided.

// import React, { useState } from 'react';
// import { useNavigate } from 'react-router-dom';
// import { toast } from 'react-toastify';
// import { Info, MapPin, Star, Upload, Clock, Calendar, Shield, Zap, Eye, Accessibility } from 'lucide-react';
// import Map, { Marker } from 'react-map-gl';
// import { parkingService } from '../services/parking.service';
// import { useMapContext } from '../context/MapContext';
// import LocationSearchBox from '../components/search/LocationSearch';
// import { reverseGeocode } from '../utils/geocoding';
// import Loader from './LoadingScreen';

// interface ParkingFormData {
//   title: string;
//   description: string;
//   pricePerHour: number;
//   street: string;
//   city: string;
//   state: string;
//   zipCode: string;
//   priceParking: number;
//   totalSpots: number;
//   country: string;
//   amenities: string[];
//   photos: FileList | null;
//   discount: number;
// }

// const amenitiesOptions = [
//   { id: 'covered', label: 'Covered', icon: Shield, color: 'text-blue-600' },
//   { id: 'security', label: '24/7 Security', icon: Shield, color: 'text-green-600' },
//   { id: 'charging', label: 'EV Charging', icon: Zap, color: 'text-purple-600' },
//   { id: 'cctv', label: 'CCTV', icon: Eye, color: 'text-red-600' },
//   { id: 'wheelchair', label: 'Wheelchair Access', icon: Accessibility, color: 'text-orange-600' }
// ];

// export default function RegisterParking() {
//   const navigate = useNavigate();
//   const { viewport, setViewport } = useMapContext();
//   const [loading, setLoading] = useState(false);

//   const [markerPosition, setMarkerPosition] = useState({
//     latitude: viewport?.latitude ?? 37.7749,
//     longitude: viewport?.longitude ?? -122.4194,
//   });

//   const [formData, setFormData] = useState<ParkingFormData>({
//     title: '',
//     description: '',
//     pricePerHour: 0,
//     priceParking: 0,
//     totalSpots: 0,
//     street: '',
//     city: '',
//     state: '',
//     zipCode: '',
//     country: '',
//     amenities: [],
//     photos: null,
//     discount: 0,
//   });

//   // validation errors state
//   const [errors, setErrors] = useState<Record<string, string>>({});

//   // Calculate discounted price
//   const discountedPrice = formData.priceParking * (1 - formData.discount / 100);
//   const savingsAmount = formData.priceParking - discountedPrice;

//   const extractLngLat = (obj: any) => {
//     const longitude = obj?.longitude ?? obj?.lng ?? obj?.lon ?? obj?.long ?? (Array.isArray(obj) ? obj[0] : undefined);
//     const latitude = obj?.latitude ?? obj?.lat ?? obj?.latitude ?? (Array.isArray(obj) ? obj[1] : undefined);
//     return { 
//       longitude: longitude !== undefined ? Number(longitude) : undefined, 
//       latitude: latitude !== undefined ? Number(latitude) : undefined 
//     };
//   };

//   const extractFromMapEvent = (evt: any) => {
//     const lngLat = evt?.lngLat ?? evt?.point ?? null;
//     if (Array.isArray(evt?.lngLat)) {
//       return { longitude: Number(evt.lngLat[0]), latitude: Number(evt.lngLat[1]) };
//     }
//     if (evt?.lngLat && typeof evt.lngLat === 'object') {
//       return { longitude: Number(evt.lngLat.lng ?? evt.lngLat[0]), latitude: Number(evt.lngLat.lat ?? evt.lngLat[1]) };
//     }
//     return { longitude: Number(evt.lng ?? evt.longitude), latitude: Number(evt.lat ?? evt.latitude) };
//   };

//   // Helper: normalize numeric string to remove leading zeros while preserving decimals like "0.5"
//   const normalizeNumericString = (raw: string, allowDecimal = false) => {
//     if (typeof raw !== 'string') raw = String(raw ?? '');
//     // trim spaces
//     raw = raw.trim();

//     if (raw === '') return '0';

//     // allow negative? not needed here
//     // If decimal allowed:
//     if (allowDecimal) {
//       // split integer and fractional parts
//       const parts = raw.split('.');
//       let intPart = parts[0] ?? '';
//       const fracPart = parts[1] ?? '';

//       // remove leading zeros from integer part but keep single zero if all zeros or empty
//       intPart = intPart.replace(/^0+(?=\d)/, '');
//       if (intPart === '') intPart = '0';

//       // if user typed multiple dots or non-number, sanitize by taking first two parts only
//       const sanitized = fracPart !== '' ? `${intPart}.${fracPart}` : intPart;
//       return sanitized;
//     } else {
//       // integer only: remove leading zeros but keep single '0'
//       const intOnly = raw.replace(/^0+(?=\d)/, '');
//       return intOnly === '' ? '0' : intOnly;
//     }
//   };

//   const validateAll = (): boolean => {
//     const newErrors: Record<string, string> = {};

//     // Title
//     if (!formData.title || formData.title.trim().length < 3) {
//       newErrors.title = 'Please enter a title (at least 3 characters).';
//     }

//     // Description
//     if (!formData.description || formData.description.trim().length < 10) {
//       newErrors.description = 'Please enter a description (at least 10 characters).';
//     }

//     // Available spots
//     if (!formData.totalSpots || formData.totalSpots < 1) {
//       newErrors.totalSpots = 'Enter number of available spots (minimum 1).';
//     }

//     // Prices
//     if (formData.priceParking === undefined || isNaN(formData.priceParking) || Number(formData.priceParking) < 0) {
//       newErrors.priceParking = 'Enter a valid base price (≥ 0).';
//     }
//     if (formData.pricePerHour === undefined || isNaN(formData.pricePerHour) || Number(formData.pricePerHour) < 0) {
//       newErrors.pricePerHour = 'Enter a valid late fee (≥ 0).';
//     }

//     // Discount
//     if (formData.discount === undefined || isNaN(formData.discount) || formData.discount < 0 || formData.discount > 100) {
//       newErrors.discount = 'Discount must be between 0 and 100.';
//     }

//     // Address fields
//     if (!formData.street || formData.street.trim().length === 0) newErrors.street = 'Street is required.';
//     if (!formData.city || formData.city.trim().length === 0) newErrors.city = 'City is required.';
//     if (!formData.state || formData.state.trim().length === 0) newErrors.state = 'State is required.';
//     if (!formData.zipCode || formData.zipCode.trim().length === 0) newErrors.zipCode = 'ZIP Code is required.';
//     if (!formData.country || formData.country.trim().length === 0) newErrors.country = 'Country is required.';

//     // Amenities - at least one
//     if (!formData.amenities || formData.amenities.length === 0) {
//       newErrors.amenities = 'Select at least one amenity.';
//     }

//     // Photos - require at least one
//     if (!formData.photos || formData.photos.length === 0) {
//       newErrors.photos = 'Please upload at least one photo.';
//     } else {
//       // ensure all are image/* mime types
//       const invalidPhoto = Array.from(formData.photos).some((f: any) => !f.type.startsWith('image/'));
//       if (invalidPhoto) {
//         newErrors.photos = 'All photos must be image files.';
//       }
//     }

//     // Marker position (map)
//     const lon = Number(markerPosition.longitude);
//     const lat = Number(markerPosition.latitude);
//     if (isNaN(lon) || isNaN(lat)) {
//       newErrors.location = 'Please pick a valid location on the map.';
//     }

//     setErrors(newErrors);

//     // if any error keys present, invalid
//     const isValid = Object.keys(newErrors).length === 0;
//     if (!isValid) {
//       toast.error('Please fill all the fields correctly before submitting.');
//     }
//     return isValid;
//   };

//   const handleSubmit = async (e: React.FormEvent) => {
//     e.preventDefault();

//     // run full validation (blocks if invalid)
//     if (!validateAll()) {
//       return;
//     }
//     setLoading(true);
//     try {
//       const address = {
//         street: formData.street,
//         city: formData.city,
//         state: formData.state,
//         zipCode: formData.zipCode,
//         country: formData.country,
//       };

//       const { longitude: rawLon, latitude: rawLat } = extractLngLat(markerPosition);
//     if (rawLon === undefined || rawLat === undefined || isNaN(Number(rawLon)) || isNaN(Number(rawLat))) {
//       toast.error('Please pick a valid location on the map before submitting.');
//       setErrors(prev => ({ ...prev, location: 'Please pick a valid location on the map.' }));
//       setLoading(false);
//       return;
//     }

//       const lon = Number(rawLon);
//       const lat = Number(rawLat);

//       // Photos exist (validator already required at least one)
//       const hasPhotos = !!formData.photos && formData.photos.length > 0;

// if (!hasPhotos) {
//       const payload = {
//         title: formData.title,
//         description: formData.description,
//         pricePerHour: Number(formData.pricePerHour),
//         priceParking: Number(formData.priceParking),
//         totalSpots: Number(formData.totalSpots),
//         address,
//         amenities: formData.amenities,
//         location: { type: 'Point', coordinates: [lon, lat] },
//         discount: Number(formData.discount),
//       };

//       await parkingService.registerSpaceJSON(payload);
//     } else {
//       const data = new FormData();
//       data.append('address', JSON.stringify(address));
//       data.append('title', formData.title);
//       data.append('description', formData.description);
//       data.append('pricePerHour', String(formData.pricePerHour));
//       data.append('priceParking', String(formData.priceParking));
//       data.append('totalSpots', String(formData.totalSpots));
//       data.set('amenities', JSON.stringify(formData.amenities));
//       data.set('discount', String(formData.discount));

//       Array.from(formData.photos!).forEach((file) => data.append('photos', file));

//       const locationObj = { type: 'Point', coordinates: [lon, lat] };
//       data.set('location', JSON.stringify(locationObj));
//       data.set('lng', String(lon));
//       data.set('lat', String(lat));

//       await parkingService.registerSpace(data);
//     }

//     toast.success('Parking space registered successfully!');
//     navigate('/');
//   } catch (err: any) {
//     console.error('Error registering parking space:', err);
//     toast.error(`Failed to register parking space: ${err.response?.data?.message || err.message}`);
//   } finally {
//     setLoading(false); // <-- hide loader
//   }
// };

//   const handleLocationSelect = (location: any) => {
//     const { longitude, latitude } = extractLngLat(location);
//     setMarkerPosition({
//       latitude: latitude ?? markerPosition.latitude,
//       longitude: longitude ?? markerPosition.longitude,
//     });
//     setFormData({
//       ...formData,
//       street: location.street || '',
//       city: location.city || '',
//       state: location.state || '',
//       zipCode: location.zipCode || '',
//       country: location.country || '',
//     });
//     setViewport({
//       ...viewport,
//       latitude: latitude ?? viewport.latitude,
//       longitude: longitude ?? viewport.longitude,
//       zoom: 14,
//     });
//     // clear location/address-related errors
//     setErrors(prev => ({ ...prev, location: '', street: '', city: '', state: '', zipCode: '', country: '' }));
//   };

//   const handleGoToCurrentLocation = () => {
//     navigator.geolocation.getCurrentPosition(
//       async (position) => {
//         const { latitude, longitude } = position.coords;
//         setMarkerPosition({ latitude, longitude });
//         setViewport({ ...viewport, latitude, longitude, zoom: 14 });

//         try {
//           const loc = await reverseGeocode(latitude, longitude);
//           setFormData((prev) => ({
//             ...prev,
//             street: loc.street || '',
//             city: loc.city || '',
//             state: loc.state || '',
//             zipCode: loc.zipCode || '',
//             country: loc.country || '',
//           }));
//           // clear address related errors
//           setErrors(prev => ({ ...prev, location: '', street: '', city: '', state: '', zipCode: '', country: '' }));
//         } catch {
//           toast.info('Location set; address lookup failed — edit fields manually if needed.');
//         }
//       },
//       () => {
//         toast.error('Failed to access your current location.');
//       }
//     );
//   };

//   const renderFileNames = () => {
//     if (!formData.photos || formData.photos.length === 0) 
//       return <span className="italic text-sm text-gray-500">No photos chosen</span>;
//     return Array.from(formData.photos).map((f, i) => 
//       <div key={i} className="text-sm text-gray-700 bg-gray-100 px-2 py-1 rounded">{(f as File).name}</div>
//     );
//   };
//   // replace your existing "if (loading) { return (...)" block with this
// if (loading) {
//   return (
//     <div className="fixed inset-0 flex flex-col items-center justify-center bg-white z-50">
//       <div className="p-6 rounded-lg shadow-xl">
//         <Loader duration={3} />
//         <p className="text-gray-900 mt-6 text-lg font-semibold">
//           Registering your parking space...
//         </p>
//       </div>
//     </div>
//   );
// }


//   return (
//     <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-950 text-gray-900 dark:text-gray-100">
//       <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
//         {/* Header Section */}
//         <div className="text-center mb-8">
//           <h1 className="text-4xl font-bold bg-gradient-to-r from-red-600 to-red-800 bg-clip-text text-transparent">
//             Register Your Parking Space
//           </h1>
//           <p className="text-lg text-gray-600 dark:text-gray-400 mt-3 max-w-2xl mx-auto">
//             List your parking space and start earning today. Fill in the details below to get started.
//           </p>
//         </div>

//         <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
//           {/* Left: Form Section */}
//           <div className="lg:col-span-2">
//             <form onSubmit={handleSubmit} className="space-y-8" noValidate>
//               {/* Basic Information Card */}
//               <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
//                 <div className="flex items-center gap-3 mb-6">
//                   <div className="p-2 bg-red-100 dark:bg-red-900 rounded-lg">
//                     <Star className="h-6 w-6 text-red-600 dark:text-red-400" />
//                   </div>
//                   <div>
//                     <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Basic Information</h2>
//                     <p className="text-sm text-gray-600 dark:text-gray-400">Tell us about your parking space</p>
//                   </div>
//                 </div>

//                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
//                   <div>
//                     <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
//                       Parking Space Title
//                     </label>
//                     <input
//                       type="text"
//                       required
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
//                       value={formData.title}
//                       onChange={(e) => {
//                         setFormData({ ...formData, title: e.target.value });
//                         setErrors(prev => ({ ...prev, title: '' }));
//                       }}
//                       placeholder="e.g., Secure Downtown Parking"
//                     />
//                     {errors.title && <div className="text-red-500 text-sm mt-1">{errors.title}</div>}
//                   </div>

//                   <div>
//                     <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
//                       Available Spots
//                     </label>
//                     <input
//                       type="number"
//                       required
//                       min="1"
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
//                       value={String(formData.totalSpots)}
//                       onChange={(e) => {
//                         // normalize leading zeros for integer field
//                         const normalized = normalizeNumericString(e.target.value, false);
//                         const val = parseInt(normalized || '0', 10);
//                         setFormData({ ...formData, totalSpots: isNaN(val) ? 0 : val });
//                         setErrors(prev => ({ ...prev, totalSpots: '' }));
//                       }}
//                     />
//                     {errors.totalSpots && <div className="text-red-500 text-sm mt-1">{errors.totalSpots}</div>}
//                   </div>

//                   <div className="md:col-span-2">
//                     <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
//                       Description
//                     </label>
//                     <textarea
//                       rows={4}
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
//                       value={formData.description}
//                       onChange={(e) => {
//                         setFormData({ ...formData, description: e.target.value });
//                         setErrors(prev => ({ ...prev, description: '' }));
//                       }}
//                       placeholder="Describe your parking space features, access instructions, and any rules..."
//                     />
//                     {errors.description && <div className="text-red-500 text-sm mt-1">{errors.description}</div>}
//                   </div>
//                 </div>
//               </div>

//               {/* Pricing Card */}
//               <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
//                 <div className="flex items-center gap-3 mb-6">
//                   <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
//                     <Clock className="h-6 w-6 text-green-600 dark:text-green-400" />
//                   </div>
//                   <div>
//                     <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Pricing Details</h2>
//                     <p className="text-sm text-gray-600 dark:text-gray-400">Set your rates and discounts</p>
//                   </div>
//                 </div>

//                 <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
//                   <div>
//                     <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
//                       Base Price per Hour (₹)
//                     </label>
//                     <input
//                       type="number"
//                       required
//                       min="0"
//                       step="0.01"
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
//                       value={String(formData.priceParking)}
//                       onChange={(e) => {
//                         // normalize leading zeros but keep decimals
//                         const normalized = normalizeNumericString(e.target.value, true);
//                         const v = parseFloat(normalized || '0');
//                         setFormData({ ...formData, priceParking: isNaN(v) ? 0 : v });
//                         setErrors(prev => ({ ...prev, priceParking: '' }));
//                       }}
//                     />
//                     {errors.priceParking && <div className="text-red-500 text-sm mt-1">{errors.priceParking}</div>}
//                   </div>

//                   <div>
//                     <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
//                       Late Fee per Hour (₹)
//                     </label>
//                     <input
//                       type="number"
//                       required
//                       min="0"
//                       step="0.01"
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
//                       value={String(formData.pricePerHour)}
//                       onChange={(e) => {
//                         const normalized = normalizeNumericString(e.target.value, true);
//                         const v = parseFloat(normalized || '0');
//                         setFormData({ ...formData, pricePerHour: isNaN(v) ? 0 : v });
//                         setErrors(prev => ({ ...prev, pricePerHour: '' }));
//                       }}
//                       placeholder="Additional charge for overtime"
//                     />
//                     {errors.pricePerHour && <div className="text-red-500 text-sm mt-1">{errors.pricePerHour}</div>}
//                   </div>

//                   <div>
//                     <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
//                       Discount (%)
//                     </label>
//                     <input
//                       type="number"
//                       min="0"
//                       max="100"
//                       step="1"
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all"
//                       value={String(formData.discount)}
//                       onChange={(e) => {
//                         // integer-like behavior for discount (no unwanted leading zeros)
//                         const normalized = normalizeNumericString(e.target.value, false);
//                         let v = parseInt(normalized || '0', 10);
//                         if (isNaN(v)) v = 0;
//                         if (v < 0) v = 0;
//                         if (v > 100) v = 100;
//                         setFormData({ ...formData, discount: v });
//                         setErrors(prev => ({ ...prev, discount: '' }));
//                       }}
//                     />
//                     {errors.discount && <div className="text-red-500 text-sm mt-1">{errors.discount}</div>}
//                   </div>
//                 </div>

//                 {/* Price Display */}
//                 {formData.discount > 0 && (
//                   <div className="mt-4 p-4 bg-gradient-to-r from-green-50 to-blue-50 dark:from-green-900/20 dark:to-blue-900/20 rounded-xl border border-green-200 dark:border-green-800">
//                     <div className="flex justify-between items-center">
//                       <div>
//                         <span className="text-sm text-gray-600 dark:text-gray-400">Original Price:</span>
//                         <span className="ml-2 text-lg font-semibold text-gray-900 dark:text-white">
//                           ₹{formData.priceParking.toFixed(2)}/hour
//                         </span>
//                       </div>
//                       <div className="text-center">
//                         <span className="text-sm text-green-600 dark:text-green-400 font-semibold">
//                           {formData.discount}% OFF
//                         </span>
//                         <div className="text-lg font-bold text-green-700 dark:text-green-300">
//                           ₹{discountedPrice.toFixed(2)}/hour
//                         </div>
//                       </div>
//                     </div>
//                   </div>
//                 )}
//               </div>

//               {/* Amenities Card */}
//               <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
//                 <div className="flex items-center gap-3 mb-6">
//                   <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
//                     <Shield className="h-6 w-6 text-blue-600 dark:text-blue-400" />
//                   </div>
//                   <div>
//                     <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Amenities</h2>
//                     <p className="text-sm text-gray-600 dark:text-gray-400">Select available features</p>
//                   </div>
//                 </div>

//                 <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
//                   {amenitiesOptions.map((amenity) => {
//                     const IconComponent = amenity.icon;
//                     const checked = formData.amenities.includes(amenity.id);
//                     return (
//                       <label
//                         key={amenity.id}
//                         className={`relative flex flex-col items-center p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${
//                           checked
//                             ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
//                             : 'border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 hover:border-gray-300'
//                         }`}
//                       >
//                         <input
//                           type="checkbox"
//                           className="absolute opacity-0"
//                           checked={checked}
//                           onChange={(e) => {
//                             const newAmenities = e.target.checked
//                               ? [...formData.amenities, amenity.id]
//                               : formData.amenities.filter((a) => a !== amenity.id);
//                             setFormData({ ...formData, amenities: newAmenities });
//                             setErrors(prev => ({ ...prev, amenities: '' }));
//                           }}
//                         />
//                         <IconComponent className={`h-8 w-8 mb-2 ${checked ? amenity.color : 'text-gray-400'}`} />
//                         <span className={`text-sm font-medium text-center ${checked ? 'text-gray-900 dark:text-white' : 'text-gray-600 dark:text-gray-400'}`}>
//                           {amenity.label}
//                         </span>
//                       </label>
//                     );
//                   })}
//                 </div>
//                 {errors.amenities && <div className="text-red-500 text-sm mt-2">{errors.amenities}</div>}
//               </div>

//               {/* Photos Card */}
//               <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
//                 <div className="flex items-center gap-3 mb-6">
//                   <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg">
//                     <Upload className="h-6 w-6 text-purple-600 dark:text-purple-400" />
//                   </div>
//                   <div>
//                     <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Photos</h2>
//                     <p className="text-sm text-gray-600 dark:text-gray-400">Upload clear images of the parking space</p>
//                   </div>
//                 </div>

//                 <div className="flex flex-col md:flex-row gap-6">
//                   <div className="flex flex-col gap-4">
//                     <label className="flex flex-col items-center justify-center w-32 h-32 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-2xl cursor-pointer hover:border-red-400 transition-colors">
//                       <Upload className="h-8 w-8 text-gray-400 mb-2" />
//                       <span className="text-sm text-gray-500 dark:text-gray-400 text-center px-2">Choose Photos</span>

//                       {formData.photos && formData.photos.length > 0 && (
//                         <div className="mt-2 text-xs text-gray-700 dark:text-gray-200 text-center px-1">
//                           {formData.photos.length === 1
//                             ? (formData.photos[0] as File).name
//                             : `${formData.photos.length} files`}
//                         </div>
//                       )}

//                       <input
//                         type="file"
//                         multiple
//                         accept="image/*"
//                         className="hidden"
//                         onChange={(e) => {
//                           // use currentTarget.files for consistency
//                           setFormData({ ...formData, photos: e.currentTarget.files });
//                           setErrors(prev => ({ ...prev, photos: '' }));
//                         }}
//                       />
//                     </label>
//                   </div>

//                   <div className="flex-1">
//                     <div className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1">Selected Photos</div>
//                     <div className="min-h-[56px]">
//                       {(!formData.photos || formData.photos.length === 0) ? (
//                         <span className="italic text-sm text-gray-500">No photos chosen</span>
//                       ) : (
//                         <div className="grid grid-cols-1 gap-2">
//                           {Array.from(formData.photos).map((f, i) => (
//                             <div key={i} className="text-sm text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded">
//                               {(f as File).name}
//                             </div>
//                           ))}
//                         </div>
//                       )}
//                     </div>
//                     {errors.photos && <div className="text-red-500 text-sm mt-2">{errors.photos}</div>}
//                   </div>
//                 </div>
//               </div>

//               {/* Submit Button */}
//               <div className="flex justify-end">
//                 <button
//                   type="submit"
//                   className="px-8 py-4 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200"
//                 >
//                   Register Parking Space
//                 </button>
//               </div>
//             </form>
//           </div>

//           {/* Right: Map & Location Section */}
//           <div className="space-y-6">
//             {/* Map Card */}
//             <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
//               <div className="p-6">
//                 <div className="flex items-center gap-3 mb-4">
//                   <div className="p-2 bg-red-100 dark:bg-red-900 rounded-lg">
//                     <MapPin className="h-6 w-6 text-red-600 dark:text-red-400" />
//                   </div>
//                   <div>
//                     <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Location</h2>
//                     <p className="text-sm text-gray-600 dark:text-gray-400">Pin your exact parking location</p>
//                   </div>
//                 </div>

//                 <div className="h-80 rounded-xl overflow-hidden mb-4 bg-gray-100 dark:bg-gray-700">
//                   <Map
//                     {...viewport}
//                     onMove={(evt) => setViewport(evt.viewState)}
//                     onClick={async (evt: any) => {
//                       const { longitude, latitude } = extractFromMapEvent(evt);
//                       if (!isNaN(latitude) && !isNaN(longitude)) {
//                         setMarkerPosition({ latitude, longitude });
//                         try {
//                           const loc = await reverseGeocode(latitude, longitude);
//                           setFormData((prev) => ({
//                             ...prev,
//                             street: loc.street || '',
//                             city: loc.city || '',
//                             state: loc.state || '',
//                             zipCode: loc.zipCode || '',
//                             country: loc.country || '',
//                           }));
//                           setErrors(prev => ({ ...prev, location: '', street: '', city: '', state: '', zipCode: '', country: '' }));
//                         } catch {
//                           toast.info('Pinned location set; address lookup failed.');
//                         }
//                       }
//                     }}
//                     mapboxAccessToken="pk.eyJ1IjoicGFya2Vhc2UxIiwiYSI6ImNtNGN1M3pmZzBkdWoya3M4OGFydjgzMzUifQ.wbsW51a7zFMq0yz0SeV6_A"
//                     style={{ width: '100%', height: '100%' }}
//                     mapStyle="mapbox://styles/mapbox/streets-v11"
//                   >
//                     {!isNaN(markerPosition.latitude) && !isNaN(markerPosition.longitude) && (
//                       <Marker
//                         latitude={markerPosition.latitude}
//                         longitude={markerPosition.longitude}
//                         draggable
//                         onDragEnd={async (evt: any) => {
//                           const { longitude, latitude } = extractFromMapEvent(evt);
//                           if (!isNaN(latitude) && !isNaN(longitude)) {
//                             setMarkerPosition({ latitude, longitude });
//                             try {
//                               const loc = await reverseGeocode(latitude, longitude);
//                               setFormData((prev) => ({
//                                 ...prev,
//                                 street: loc.street || '',
//                                 city: loc.city || '',
//                                 state: loc.state || '',
//                                 zipCode: loc.zipCode || '',
//                                 country: loc.country || '',
//                               }));
//                               setErrors(prev => ({ ...prev, location: '', street: '', city: '', state: '', zipCode: '', country: '' }));
//                             } catch {
//                               toast.info('Pinned location set; address lookup failed.');
//                             }
//                           }
//                         }}
//                       >
//                         <div className="relative">
//                           <div className="animate-ping absolute -inset-1 bg-red-400 rounded-full opacity-75"></div>
//                           <MapPin className="h-8 w-8 text-red-600 relative" fill="currentColor" />
//                         </div>
//                       </Marker>
//                     )}
//                   </Map>
//                 </div>

//                 <LocationSearchBox
//                   onLocationSelect={handleLocationSelect}
//                   onGoToCurrentLocation={handleGoToCurrentLocation}
//                 />

//                 <div className="grid grid-cols-1 gap-4 mt-4">
//                   <input
//                     type="text"
//                     required
//                     className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
//                     value={formData.street}
//                     onChange={(e) => {
//                       setFormData({ ...formData, street: e.target.value });
//                       setErrors(prev => ({ ...prev, street: '' }));
//                     }}
//                     placeholder="Street Address"
//                   />
//                   {errors.street && <div className="text-red-500 text-sm mt-1">{errors.street}</div>}
                  
//                   <div className="grid grid-cols-2 gap-4">
//                     <input
//                       type="text"
//                       required
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
//                       value={formData.city}
//                       onChange={(e) => {
//                         setFormData({ ...formData, city: e.target.value });
//                         setErrors(prev => ({ ...prev, city: '' }));
//                       }}
//                       placeholder="City"
//                     />
//                     <input
//                       type="text"
//                       required
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
//                       value={formData.state}
//                       onChange={(e) => {
//                         setFormData({ ...formData, state: e.target.value });
//                         setErrors(prev => ({ ...prev, state: '' }));
//                       }}
//                       placeholder="State"
//                     />
//                   </div>
//                   {(errors.city || errors.state) && <div className="text-red-500 text-sm mt-1">{errors.city || errors.state}</div>}

//                   <div className="grid grid-cols-2 gap-4">
//                     <input
//                       type="text"
//                       required
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
//                       value={formData.zipCode}
//                       onChange={(e) => {
//                         setFormData({ ...formData, zipCode: e.target.value });
//                         setErrors(prev => ({ ...prev, zipCode: '' }));
//                       }}
//                       placeholder="ZIP Code"
//                     />
//                     <input
//                       type="text"
//                       required
//                       className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
//                       value={formData.country}
//                       onChange={(e) => {
//                         setFormData({ ...formData, country: e.target.value });
//                         setErrors(prev => ({ ...prev, country: '' }));
//                       }}
//                       placeholder="Country"
//                     />
//                   </div>
//                   {(errors.zipCode || errors.country) && <div className="text-red-500 text-sm mt-1">{errors.zipCode || errors.country}</div>}
//                 </div>
//               </div>

//               {/* Tips Card */}
//               <div className="bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-2xl shadow-lg border border-blue-200 dark:border-blue-800 p-6">
//                 <h3 className="font-semibold text-blue-900 dark:text-blue-100 mb-3 flex items-center gap-2">
//                   <Info className="h-5 w-5" />
//                   Pro Tips for Success
//                 </h3>
//                 <ul className="space-y-2 text-sm text-blue-800 dark:text-blue-200">
//                   <li className="flex items-start gap-2">
//                     <Star className="h-4 w-4 mt-0.5 flex-shrink-0" />
//                     <span>Use high-quality photos showing entrance and parking layout</span>
//                   </li>
//                   <li className="flex items-start gap-2">
//                     <Star className="h-4 w-4 mt-0.5 flex-shrink-0" />
//                     <span>Set competitive prices with occasional discounts to attract customers</span>
//                   </li>
//                   <li className="flex items-start gap-2">
//                     <Star className="h-4 w-4 mt-0.5 flex-shrink-0" />
//                     <span>Be accurate about availability to maintain good ratings</span>
//                   </li>
//                   <li className="flex items-start gap-2">
//                     <Star className="h-4 w-4 mt-0.5 flex-shrink-0" />
//                     <span>Highlight unique amenities to stand out from competitors</span>
//                   </li>
//                 </ul>
//               </div>
//             </div>
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }

// frontend/src/pages/registrationsparking.tsx

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Info, MapPin, Star, Upload, Clock, Calendar, Shield, Zap, Eye, Accessibility, Car, Truck, Bike, Plus, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import 'mapbox-gl/dist/mapbox-gl.css';
import Map, { Marker } from 'react-map-gl';
import { parkingService } from '../services/parking.service';
import { useMapContext } from '../context/MapContext';
import LocationSearchBox from '../components/search/LocationSearch';
import Loader from './LoadingScreen';
import { parkingSchema } from '../schemas';
import { reverseGeocode } from '../utils/geocoding';
import { useAuth } from '../context/AuthContext';
import { clearDraft, draftKey, loadDraft, saveDraft } from '../utils/formDraft';

// ─── Types ────────────────────────────────────────────────────────────────────

interface PricingSlab {
  fromHour: number;
  toHour: number;
  price: number;
  type: 'fixed' | 'increment';
}

interface VehiclePricing {
  slabs: PricingSlab[];
}

interface Pricing {
  hourly: {
    twoWheeler: VehiclePricing;
    fourWheeler: VehiclePricing;
    heavyWheeler: VehiclePricing;
  };
  day: {
    twoWheeler: number;
    fourWheeler: number;
    heavyWheeler: number;
  };
  pass: {
    weekly: { twoWheeler: number; fourWheeler: number; heavyWheeler: number };
    monthly: { twoWheeler: number; fourWheeler: number; heavyWheeler: number };
  };
}

interface PricingOverride {
  type: 'date_range' | 'day_of_week';
  startDateTime?: string;
  endDateTime?: string;
  daysOfWeek?: number[];
  pricing?: Partial<Pricing>;
}

interface SlotOverride {
  type: 'date_range' | 'day_of_week';
  startDateTime?: string;
  endDateTime?: string;
  daysOfWeek?: number[];
  totalSpots: number;
}

interface ParkingFormData {
  title: string;
  description: string;
  // pricing fields
  priceParking: number;      // base price per hour
  lateFeePerHour: number;    // late fee (was wrongly mapped to pricePerHour before)
  discount: number;
  // spots
  totalSpots: number;
  vehicleSpots: {
    twoWheeler: number;
    fourWheeler: number;
    heavyWheeler: number;
  };
  // address
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  // amenities & photos
  amenities: string[];
  photos: FileList | null;
  // registration type
  registrationType: 'permanent' | 'duration';
  parkingType: 'private' | 'government' | 'home';
  startDateTime: string;
  endDateTime: string;
  // advanced pricing
  pricing: Pricing;
  pricingOverrides: PricingOverride[];
  slotOverrides: SlotOverride[];
  walkInReservePercent: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const amenitiesOptions = [
  { id: 'covered', label: 'Covered', icon: Shield, color: 'text-blue-600' },
  { id: 'security', label: '24/7 Security', icon: Shield, color: 'text-green-600' },
  { id: 'charging', label: 'EV Charging', icon: Zap, color: 'text-purple-600' },
  { id: 'cctv', label: 'CCTV', icon: Eye, color: 'text-red-600' },
  { id: 'wheelchair', label: 'Wheelchair Access', icon: Accessibility, color: 'text-orange-600' },
  { id: 'concrete_surface', label: 'Concrete Surface', icon: Shield, color: 'text-gray-600' },
  { id: 'open_land', label: 'Open Land', icon: MapPin, color: 'text-yellow-600' },
  { id: 'valet_parking', label: 'Valet Parking', icon: Car, color: 'text-indigo-600' },
];

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const defaultPricing = (): Pricing => ({
  hourly: {
    twoWheeler: { slabs: [] },
    fourWheeler: { slabs: [] },
    heavyWheeler: { slabs: [] },
  },
  day: { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 },
  pass: {
    weekly: { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 },
    monthly: { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 },
  },
});

// ─── Component ────────────────────────────────────────────────────────────────

export default function RegisterParking() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { viewport, setViewport } = useMapContext();
  const { user } = useAuth();
  const DRAFT_KEY = draftKey('register-parking', user);
  // Progress saved from a previous visit (photos can't be stored; re-pick them)
  const [draft, setDraft] = useState(() => loadDraft<any>(DRAFT_KEY));
  const [loading, setLoading] = useState(false);
  const [showAdvancedPricing, setShowAdvancedPricing] = useState(draft?.data?.showAdvancedPricing ?? false);
  const [showOverrides, setShowOverrides] = useState(draft?.data?.showOverrides ?? false);

  const [markerPosition, setMarkerPosition] = useState(draft?.data?.markerPosition ?? {
    latitude: viewport?.latitude ?? 37.7749,
    longitude: viewport?.longitude ?? -122.4194,
  });

  const [formData, setFormData] = useState<ParkingFormData>(() => ({
    title: '',
    description: '',
    priceParking: 0,
    lateFeePerHour: 0,
    discount: 0,
    totalSpots: 0,
    vehicleSpots: { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 },
    street: '',
    city: '',
    state: '',
    zipCode: '',
    country: '',
    amenities: [],
    registrationType: 'permanent',
    parkingType: 'private',
    startDateTime: '',
    endDateTime: '',
    pricing: defaultPricing(),
    pricingOverrides: [],
    slotOverrides: [],
    walkInReservePercent: '10',
    ...(draft?.data?.formData || {}),
    photos: null,
  }));

  const [errors, setErrors] = useState<Record<string, string>>({});

  // ── Autosave ──
  // Saves instantly on every change (no debounce), and once more when the tab
  // is hidden/closed/refreshed, so nothing typed is ever lost.
  const [lastSaved, setLastSaved] = useState<number | null>(null);
  const initialSnapshot = React.useRef<string | null>(null);
  const latest = React.useRef<any>(null);
  const restoredFor = React.useRef<string | null>(draft ? DRAFT_KEY : null);

  const persist = React.useCallback(() => {
    if (!user || !latest.current) return;
    const { formData: fd, markerPosition: mp, showAdvancedPricing: sa, showOverrides: so } = latest.current;
    const { photos, ...rest } = fd;
    const snap = JSON.stringify(rest);
    if (initialSnapshot.current === null) { initialSnapshot.current = snap; return; }
    if (snap === initialSnapshot.current && !draft) return; // nothing entered yet
    saveDraft(DRAFT_KEY, { formData: rest, markerPosition: mp, showAdvancedPricing: sa, showOverrides: so });
    setLastSaved(Date.now());
  }, [user, DRAFT_KEY, draft]);

  latest.current = { formData, markerPosition, showAdvancedPricing, showOverrides };

  useEffect(() => { persist(); }, [formData, markerPosition, showAdvancedPricing, showOverrides, persist]);

  useEffect(() => {
    const flush = () => persist();
    const onVis = () => { if (document.visibilityState === 'hidden') persist(); };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [persist]);

  // If the user finished loading after this form mounted, restore their draft then.
  useEffect(() => {
    if (!user || restoredFor.current === DRAFT_KEY) return;
    restoredFor.current = DRAFT_KEY;
    const d = loadDraft<any>(DRAFT_KEY);
    if (!d) return;
    setDraft(d);
    setFormData(prev => ({ ...prev, ...(d.data?.formData || {}), photos: null }));
    if (d.data?.markerPosition) setMarkerPosition(d.data.markerPosition);
  }, [user, DRAFT_KEY]);

  const startOver = () => {
    if (!window.confirm('Discard the saved progress and start a fresh form?')) return;
    clearDraft(DRAFT_KEY);
    window.location.reload();
  };

  // ─── Helpers ──────────────────────────────────────────────────────────────

  const discountedPrice = formData.priceParking * (1 - formData.discount / 100);

  const extractLngLat = (obj: any) => {
    const longitude = obj?.longitude ?? obj?.lng ?? obj?.lon ?? obj?.long ?? (Array.isArray(obj) ? obj[0] : undefined);
    const latitude = obj?.latitude ?? obj?.lat ?? (Array.isArray(obj) ? obj[1] : undefined);
    return {
      longitude: longitude !== undefined ? Number(longitude) : undefined,
      latitude: latitude !== undefined ? Number(latitude) : undefined,
    };
  };

  const extractFromMapEvent = (evt: any) => {
    if (Array.isArray(evt?.lngLat)) return { longitude: Number(evt.lngLat[0]), latitude: Number(evt.lngLat[1]) };
    if (evt?.lngLat && typeof evt.lngLat === 'object') return { longitude: Number(evt.lngLat.lng ?? evt.lngLat[0]), latitude: Number(evt.lngLat.lat ?? evt.lngLat[1]) };
    return { longitude: Number(evt.lng ?? evt.longitude), latitude: Number(evt.lat ?? evt.latitude) };
  };

  const normalizeNumericString = (raw: string, allowDecimal = false) => {
    if (typeof raw !== 'string') raw = String(raw ?? '');
    raw = raw.trim();
    if (raw === '') return '0';
    if (allowDecimal) {
      const parts = raw.split('.');
      let intPart = (parts[0] ?? '').replace(/^0+(?=\d)/, '');
      if (intPart === '') intPart = '0';
      return parts[1] !== undefined ? `${intPart}.${parts[1]}` : intPart;
    }
    const intOnly = raw.replace(/^0+(?=\d)/, '');
    return intOnly === '' ? '0' : intOnly;
  };

  const setField = <K extends keyof ParkingFormData>(key: K, value: ParkingFormData[K]) => {
    setFormData(prev => ({ ...prev, [key]: value }));
    setErrors(prev => ({ ...prev, [key]: '' }));
  };

  // ─── Slab helpers ─────────────────────────────────────────────────────────

  const addSlab = (vehicle: 'twoWheeler' | 'fourWheeler' | 'heavyWheeler') => {
    const slabs = [...formData.pricing.hourly[vehicle].slabs];
    const lastTo = slabs.length > 0 ? slabs[slabs.length - 1].toHour : 0;
    slabs.push({ fromHour: lastTo, toHour: lastTo + 1, price: 0, type: slabs.length === 0 ? 'fixed' : 'increment' });
    setFormData(prev => ({
      ...prev,
      pricing: { ...prev.pricing, hourly: { ...prev.pricing.hourly, [vehicle]: { slabs } } },
    }));
  };

  const removeSlab = (vehicle: 'twoWheeler' | 'fourWheeler' | 'heavyWheeler', idx: number) => {
    const slabs = formData.pricing.hourly[vehicle].slabs.filter((_, i) => i !== idx);
    setFormData(prev => ({
      ...prev,
      pricing: { ...prev.pricing, hourly: { ...prev.pricing.hourly, [vehicle]: { slabs } } },
    }));
  };

  const updateSlab = (vehicle: 'twoWheeler' | 'fourWheeler' | 'heavyWheeler', idx: number, field: keyof PricingSlab, value: any) => {
    const slabs = formData.pricing.hourly[vehicle].slabs.map((s, i) => i === idx ? { ...s, [field]: value } : s);
    setFormData(prev => ({
      ...prev,
      pricing: { ...prev.pricing, hourly: { ...prev.pricing.hourly, [vehicle]: { slabs } } },
    }));
  };

  const updateDayPrice = (vehicle: 'twoWheeler' | 'fourWheeler' | 'heavyWheeler', value: number) => {
    setFormData(prev => ({ ...prev, pricing: { ...prev.pricing, day: { ...prev.pricing.day, [vehicle]: value } } }));
  };

  const updatePassPrice = (period: 'weekly' | 'monthly', vehicle: 'twoWheeler' | 'fourWheeler' | 'heavyWheeler', value: number) => {
    setFormData(prev => ({
      ...prev,
      pricing: { ...prev.pricing, pass: { ...prev.pricing.pass, [period]: { ...prev.pricing.pass[period], [vehicle]: value } } },
    }));
  };

  // ─── Override helpers ──────────────────────────────────────────────────────

  const addPricingOverride = () => {
    setFormData(prev => ({ ...prev, pricingOverrides: [...prev.pricingOverrides, { type: 'date_range', startDateTime: '', endDateTime: '', daysOfWeek: [] }] }));
  };

  const removePricingOverride = (idx: number) => {
    setFormData(prev => ({ ...prev, pricingOverrides: prev.pricingOverrides.filter((_, i) => i !== idx) }));
  };

  const updatePricingOverride = (idx: number, field: keyof PricingOverride, value: any) => {
    setFormData(prev => ({
      ...prev,
      pricingOverrides: prev.pricingOverrides.map((o, i) => i === idx ? { ...o, [field]: value } : o),
    }));
  };

  const addSlotOverride = () => {
    setFormData(prev => ({ ...prev, slotOverrides: [...prev.slotOverrides, { type: 'date_range', startDateTime: '', endDateTime: '', daysOfWeek: [], totalSpots: 1 }] }));
  };

  const removeSlotOverride = (idx: number) => {
    setFormData(prev => ({ ...prev, slotOverrides: prev.slotOverrides.filter((_, i) => i !== idx) }));
  };

  const updateSlotOverride = (idx: number, field: keyof SlotOverride, value: any) => {
    setFormData(prev => ({
      ...prev,
      slotOverrides: prev.slotOverrides.map((o, i) => i === idx ? { ...o, [field]: value } : o),
    }));
  };

  // ─── Validation ───────────────────────────────────────────────────────────

  const validateAll = (): boolean => {
    const newErrors: Record<string, string> = {};

    const validationPayload = {
      title: formData.title,
      description: formData.description,
      street: formData.street,
      city: formData.city,
      state: formData.state,
      country: formData.country,
      zipCode: formData.zipCode,
      latitude: markerPosition.latitude,
      longitude: markerPosition.longitude,
      totalSpots: formData.totalSpots,
      priceParking: formData.priceParking,
      pricePerHour: formData.lateFeePerHour,
      discount: formData.discount,
      startDateTime: formData.registrationType === 'duration' ? formData.startDateTime : undefined,
      endDateTime: formData.registrationType === 'duration' ? formData.endDateTime : undefined,
      amenities: formData.amenities,
      photos: formData.photos ? Array.from(formData.photos) : [],
    };

    const validationResult = parkingSchema.safeParse(validationPayload);

    if (!validationResult.success) {
      const errList = validationResult.error?.errors || validationResult.error?.issues || [];
      errList.forEach((err) => {
        const path = err.path.join('.');
        newErrors[path] = err.message;
      });
    }

    // Hourly slab validation
    const vehicles = ['twoWheeler', 'fourWheeler', 'heavyWheeler'] as const;
    for (const v of vehicles) {
      const slabs = formData.pricing.hourly[v].slabs;
      if (slabs.length > 0 && (slabs[0].type !== 'fixed' || slabs[0].fromHour !== 0)) {
        newErrors[`slab_${v}`] = `${v}: first slab must start at hour 0 and be type "fixed".`;
      }
    }

    setErrors(newErrors);
    const isValid = Object.keys(newErrors).length === 0;
    if (!isValid) toast.error('Please fill all the fields correctly before submitting.');
    return isValid;
  };

  // ─── Submit ───────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAll()) return;
    setLoading(true);

    try {
      const address = { street: formData.street, city: formData.city, state: formData.state, zipCode: formData.zipCode, country: formData.country };
      const { longitude: rawLon, latitude: rawLat } = extractLngLat(markerPosition);

      if (rawLon === undefined || rawLat === undefined || isNaN(Number(rawLon)) || isNaN(Number(rawLat))) {
        toast.error('Please pick a valid location on the map before submitting.');
        setErrors(prev => ({ ...prev, location: 'Please pick a valid location on the map.' }));
        setLoading(false);
        return;
      }

      const lon = Number(rawLon);
      const lat = Number(rawLat);

      const data = new FormData();

      // Core fields
      data.append('title', formData.title);
      data.append('description', formData.description);
      data.append('priceParking', String(formData.priceParking));
      data.append('lateFeePerHour', String(formData.lateFeePerHour));   // ✅ correct field name
      data.append('pricePerHour', String(formData.lateFeePerHour));     // ✅ also send as pricePerHour for backward-compat
      data.append('totalSpots', String(formData.totalSpots));
      data.append('discount', String(formData.discount));
      data.append('registrationType', formData.registrationType);
      data.append('parkingType', formData.parkingType);

      // Duration fields
      if (formData.registrationType === 'duration') {
        data.append('startDateTime', formData.startDateTime);
        data.append('endDateTime', formData.endDateTime);
      }

      // Address
      data.append('address', JSON.stringify(address));

      // Location
      const locationObj = { type: 'Point', coordinates: [lon, lat] };
      data.set('location', JSON.stringify(locationObj));
      data.set('lng', String(lon));
      data.set('lat', String(lat));

      // Amenities
      data.set('amenities', JSON.stringify(formData.amenities));

      // Vehicle spots
      data.append('vehicleSpots', JSON.stringify(formData.vehicleSpots));

      // Pricing
      data.append('pricing', JSON.stringify(formData.pricing));

      // Overrides
      data.append('pricingOverrides', JSON.stringify(formData.pricingOverrides));
      data.append('slotOverrides', JSON.stringify(formData.slotOverrides));
      data.append('walkInReservePercent', formData.walkInReservePercent);

      // Photos
      if (formData.photos) {
        Array.from(formData.photos).forEach(file => data.append('photos', file));
      }

      await parkingService.registerSpace(data);
      clearDraft(DRAFT_KEY);
      toast.success('Parking space registered successfully!');
      navigate('/');
    } catch (err: any) {
      console.error('Error registering parking space:', err);
      toast.error(`Failed to register parking space: ${err.response?.data?.message || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // ─── Location handlers ────────────────────────────────────────────────────

  const handleLocationSelect = (location: any) => {
    const { longitude, latitude } = extractLngLat(location);
    setMarkerPosition({ latitude: latitude ?? markerPosition.latitude, longitude: longitude ?? markerPosition.longitude });
    setFormData(prev => ({ ...prev, street: location.street || '', city: location.city || '', state: location.state || '', zipCode: location.zipCode || '', country: location.country || '' }));
    setViewport({ ...viewport, latitude: latitude ?? viewport.latitude, longitude: longitude ?? viewport.longitude, zoom: 14 });
    setErrors(prev => ({ ...prev, location: '', street: '', city: '', state: '', zipCode: '', country: '' }));
  };

  const handleGoToCurrentLocation = () => {
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setMarkerPosition({ latitude, longitude });
        setViewport({ ...viewport, latitude, longitude, zoom: 14 });
        try {
          const loc = await reverseGeocode(latitude, longitude);
          setFormData(prev => ({ ...prev, street: loc.street || '', city: loc.city || '', state: loc.state || '', zipCode: loc.zipCode || '', country: loc.country || '' }));
          setErrors(prev => ({ ...prev, location: '', street: '', city: '', state: '', zipCode: '', country: '' }));
        } catch {
          toast.info('Location set; address lookup failed — edit fields manually if needed.');
        }
      },
      () => toast.error('Failed to access your current location.')
    );
  };

  // ─── Render helpers ───────────────────────────────────────────────────────

  const inputCls = "w-full glass-input rounded-2xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none transition-all";
  const labelCls = "block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2";
  const errorCls = "text-rose-500 text-xs font-semibold mt-1";

  const vehicleLabels: Record<string, { label: string; icon: any }> = {
    twoWheeler: { label: '2-Wheeler', icon: Bike },
    fourWheeler: { label: '4-Wheeler', icon: Car },
    heavyWheeler: { label: 'Heavy Vehicle', icon: Truck },
  };

  // ─── Loading screen ───────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-slate-950/80 backdrop-blur-md z-50">
        <div className="glass-modal p-8 rounded-3xl shadow-2xl text-center space-y-4">
          <Loader duration={3} />
          <p className="text-white text-base font-bold">Registering your parking space...</p>
        </div>
      </div>
    );
  }

  // ─── Main render ──────────────────────────────────────────────────────────

  return (
    <div className="md:pb-0 pb-24 min-h-screen space-y-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-xl border border-white/60 dark:border-white/10 text-center">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {t('registerSpacePage.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-xl mx-auto font-medium">
            {t('registerSpacePage.subtitle')}
          </p>
        </div>

        {lastSaved && (
          <p className="text-xs text-right text-slate-500 dark:text-slate-400 -mb-4">
            ✓ Progress saved automatically · {new Date(lastSaved).toLocaleTimeString()}
          </p>
        )}

        {draft && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800 text-sm text-teal-900 dark:text-teal-200">
            <span>
              <b>Welcome back — we saved your progress</b> from {new Date(draft.savedAt).toLocaleString()}.
              Your details are filled in; please re-add the photos.
            </span>
            <span className="flex gap-2">
              <button type="button" onClick={() => setDraft(null)} className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold">Continue</button>
              <button type="button" onClick={startOver} className="px-3 py-1.5 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 font-semibold">Start over</button>
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* ── Left: Form ── */}
          <div className="lg:col-span-2">
            <form onSubmit={handleSubmit} className="space-y-8" noValidate>

              {/* ── Basic Information ── */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 bg-red-100 dark:bg-red-900 rounded-lg">
                    <Star className="h-6 w-6 text-red-600 dark:text-red-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{t('registerSpacePage.basicInfo')}</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{t('registerSpacePage.basicInfoSub')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <label className={labelCls}>{t('registerSpacePage.spaceTitle')}</label>
                    <input type="text" required className={inputCls} value={formData.title}
                      onChange={e => { setField('title', e.target.value); }} placeholder="e.g., Secure Downtown Parking" />
                    {errors.title && <div className={errorCls}>{errors.title}</div>}
                  </div>

                  <div>
                    <label className={labelCls}>{t('registerSpacePage.totalSpots')}</label>
                    <input type="number" required min="1" className={inputCls} value={String(formData.totalSpots)}
                      onChange={e => { const v = parseInt(normalizeNumericString(e.target.value, false) || '0', 10); setField('totalSpots', isNaN(v) ? 0 : v); }} />
                    {errors.totalSpots && <div className={errorCls}>{errors.totalSpots}</div>}
                  </div>
                  
                  <div>
                    <label className={labelCls}>{t('registerSpacePage.walkInReserve')}</label>
                    <input type="number" min="0" max="100" className={inputCls} value={String(formData.walkInReservePercent)}
                      onChange={e => { setField('walkInReservePercent', e.target.value); }} placeholder="Default: 10" />
                    <p className="text-xs text-gray-500 mt-1">Leave empty to use global default (10%)</p>
                  </div>

                  <div className="md:col-span-3">
                    <label className={labelCls}>{t('registerSpacePage.description', 'Description')}</label>
                    <textarea rows={4} className={inputCls} value={formData.description}
                      onChange={e => setField('description', e.target.value)}
                      placeholder={t('registerSpacePage.descriptionPlaceholder', 'Describe your parking space features, access instructions, and any rules...')} />
                    {errors.description && <div className={errorCls}>{errors.description}</div>}
                  </div>
                </div>
              </div>

              {/* ── Parking Facility Category (Private, Government, Home) ── */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 bg-indigo-100 dark:bg-indigo-900 rounded-lg">
                    <Shield className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{t('registerSpacePage.operatingTypeTitle', 'Parking Facility Category')}</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{t('registerSpacePage.operatingType', 'Select the governance or property classification')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-2">
                  {(['private', 'government', 'home'] as const).map(type => (
                    <label
                      key={type}
                      className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 cursor-pointer transition-all text-center ${
                        formData.parkingType === type
                          ? 'border-red-500 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 font-bold'
                          : 'border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        className="hidden"
                        name="parkingType"
                        value={type}
                        checked={formData.parkingType === type}
                        onChange={() => setField('parkingType', type)}
                      />
                      <span className="capitalize font-semibold text-base">
                        {type === 'private' ? t('registerSpacePage.commercial', 'Private') : type === 'government' ? t('registerSpacePage.government', 'Government') : t('registerSpacePage.residential', 'Home')}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {type === 'private'
                          ? 'Commercial & business lots'
                          : type === 'government'
                          ? 'Municipal & smart city'
                          : 'Residential driveway / house'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* ── Registration Type ── */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 bg-orange-100 dark:bg-orange-900 rounded-lg">
                    <Calendar className="h-6 w-6 text-orange-600 dark:text-orange-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{t('registerSpacePage.regTypeTitle', 'Registration Type')}</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{t('registerSpacePage.regTypeSub', 'Permanent listing or fixed duration?')}</p>
                  </div>
                </div>

                <div className="flex gap-4 mb-4">
                  {(['permanent', 'duration'] as const).map(type => (
                    <label key={type}
                      className={`flex-1 flex items-center justify-center gap-2 p-4 rounded-xl border-2 cursor-pointer transition-all ${formData.registrationType === type ? 'border-red-500 bg-red-50 dark:bg-red-900/20' : 'border-gray-200 dark:border-gray-600 hover:border-gray-300'}`}>
                      <input type="radio" className="hidden" name="registrationType" value={type}
                        checked={formData.registrationType === type}
                        onChange={() => setField('registrationType', type)} />
                      <span className="font-medium capitalize">{type === 'permanent' ? t('registerSpacePage.permanent', 'Permanent') : t('registerSpacePage.duration', 'Duration')}</span>
                    </label>
                  ))}
                </div>

                {formData.registrationType === 'duration' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                    <div>
                      <label className={labelCls}>Start Date & Time</label>
                      <input type="datetime-local" className={inputCls} value={formData.startDateTime}
                        onChange={e => { setFormData(prev => ({ ...prev, startDateTime: e.target.value })); setErrors(prev => ({ ...prev, startDateTime: '' })); }} />
                      {errors.startDateTime && <div className={errorCls}>{errors.startDateTime}</div>}
                    </div>
                    <div>
                      <label className={labelCls}>End Date & Time</label>
                      <input type="datetime-local" className={inputCls} value={formData.endDateTime}
                        onChange={e => { setFormData(prev => ({ ...prev, endDateTime: e.target.value })); setErrors(prev => ({ ...prev, endDateTime: '' })); }} />
                      {errors.endDateTime && <div className={errorCls}>{errors.endDateTime}</div>}
                    </div>
                  </div>
                )}
              </div>

              {/* ── Vehicle Spots ── */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 bg-cyan-100 dark:bg-cyan-900 rounded-lg">
                    <Car className="h-6 w-6 text-cyan-600 dark:text-cyan-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{t('registerSpacePage.vehicleSpotsTitle', 'Vehicle Spots')}</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{t('registerSpacePage.vehicleSpotsSub', 'Spots per vehicle type (leave 0 if not applicable)')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {(['twoWheeler', 'fourWheeler', 'heavyWheeler'] as const).map(v => {
                    const { label, icon: Icon } = vehicleLabels[v];
                    return (
                      <div key={v}>
                        <label className={labelCls}>
                          <span className="flex items-center gap-1"><Icon className="h-4 w-4 inline" /> {label}</span>
                        </label>
                        <input type="number" min="0" className={inputCls} value={String(formData.vehicleSpots[v])}
                          onChange={e => {
                            const val = parseInt(normalizeNumericString(e.target.value, false) || '0', 10);
                            setFormData(prev => ({ ...prev, vehicleSpots: { ...prev.vehicleSpots, [v]: isNaN(val) ? 0 : val } }));
                          }} />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ── Pricing ── */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 bg-green-100 dark:bg-green-900 rounded-lg">
                    <Clock className="h-6 w-6 text-green-600 dark:text-green-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">{t('registerSpacePage.pricingDetailsTitle', 'Pricing Details')}</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">{t('registerSpacePage.pricingDetailsSub', 'Set your rates and discounts')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                  <div>
                    <label className={labelCls}>{t('registerSpacePage.lateFeePerHour', 'Late Fee per Hour (₹)')}</label>
                    <input type="number" required min="0" step="0.01" className={inputCls} value={String(formData.lateFeePerHour)}
                      onChange={e => { const v = parseFloat(normalizeNumericString(e.target.value, true) || '0'); setField('lateFeePerHour', isNaN(v) ? 0 : v); }}
                      placeholder={t('registerSpacePage.lateFeePlaceholder', 'Additional charge for overtime')} />
                    {errors.lateFeePerHour && <div className={errorCls}>{errors.lateFeePerHour}</div>}
                  </div>

                  <div>
                    <label className={labelCls}>Discount (%)</label>
                    <input type="number" min="0" max="100" step="1" className={inputCls} value={String(formData.discount)}
                      onChange={e => { let v = parseInt(normalizeNumericString(e.target.value, false) || '0', 10); if (isNaN(v)) v = 0; v = Math.max(0, Math.min(100, v)); setField('discount', v); }} />
                    {errors.discount && <div className={errorCls}>{errors.discount}</div>}
                  </div>
                </div>


                {/* Advanced Pricing Toggle */}
                <button type="button" onClick={() => setShowAdvancedPricing(p => !p)}
                  className="mt-6 flex items-center gap-2 text-sm font-medium text-red-600 dark:text-red-400 hover:underline">
                  {showAdvancedPricing ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  {showAdvancedPricing ? 'Hide' : 'Show'} Advanced Hourly / Day / Pass Pricing
                </button>

                {showAdvancedPricing && (
                  <div className="mt-4 space-y-6">
                    {/* Hourly Slabs per vehicle */}
                    {(['twoWheeler', 'fourWheeler', 'heavyWheeler'] as const).map(v => {
                      const { label, icon: Icon } = vehicleLabels[v];
                      return (
                        <div key={v} className="border border-gray-200 dark:border-gray-600 rounded-xl p-4">
                          <div className="flex items-center justify-between mb-3">
                            <span className="font-medium flex items-center gap-1 text-gray-900 dark:text-white">
                              <Icon className="h-4 w-4" /> {label} — Hourly Slabs
                            </span>
                            <button type="button" onClick={() => addSlab(v)}
                              className="flex items-center gap-1 text-sm text-red-600 dark:text-red-400 hover:underline">
                              <Plus className="h-4 w-4" /> Add Slab
                            </button>
                          </div>

                          {errors[`slab_${v}`] && <div className={errorCls}>{errors[`slab_${v}`]}</div>}

                          {formData.pricing.hourly[v].slabs.length === 0 && (
                            <p className="text-sm text-gray-500 italic">No slabs added. First slab must start at hour 0 and be type "fixed".</p>
                          )}

                          {formData.pricing.hourly[v].slabs.map((slab, idx) => (
                            <div key={idx} className="grid grid-cols-4 gap-2 mb-2 items-end">
                              <div>
                                <label className="text-xs text-gray-500 mb-1 block">From Hr</label>
                                <input type="number" min="0" className={inputCls + ' py-2 text-sm'} value={slab.fromHour}
                                  onChange={e => updateSlab(v, idx, 'fromHour', Number(e.target.value))} />
                              </div>
                              <div>
                                <label className="text-xs text-gray-500 mb-1 block">To Hr</label>
                                <input type="number" min="0" className={inputCls + ' py-2 text-sm'} value={slab.toHour}
                                  onChange={e => updateSlab(v, idx, 'toHour', Number(e.target.value))} />
                              </div>
                              <div>
                                <label className="text-xs text-gray-500 mb-1 block">Price (₹)</label>
                                <input type="number" min="0" step="0.01" className={inputCls + ' py-2 text-sm'} value={slab.price}
                                  onChange={e => updateSlab(v, idx, 'price', Number(e.target.value))} />
                              </div>
                              <div className="flex gap-1">
                                <div className="flex-1">
                                  <label className="text-xs text-gray-500 mb-1 block">Type</label>
                                  <select className={inputCls + ' py-2 text-sm'} value={slab.type}
                                    onChange={e => updateSlab(v, idx, 'type', e.target.value as 'fixed' | 'increment')}>
                                    <option value="fixed">Fixed</option>
                                    <option value="increment">Increment</option>
                                  </select>
                                </div>
                                {idx > 0 && (
                                  <button type="button" onClick={() => removeSlab(v, idx)}
                                    className="mt-5 p-2 text-red-500 hover:text-red-700">
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}

                          {/* Day price for this vehicle */}
                          <div className="mt-3 flex items-center gap-3">
                            <label className="text-sm text-gray-600 dark:text-gray-400 whitespace-nowrap">Day Price (₹):</label>
                            <input type="number" min="0" step="0.01" className={inputCls + ' py-2 text-sm'} value={formData.pricing.day[v]}
                              onChange={e => updateDayPrice(v, Number(e.target.value))} />
                          </div>

                          {/* Pass prices */}
                          <div className="mt-3 grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-gray-500 mb-1 block">Weekly Pass (₹)</label>
                              <input type="number" min="0" step="0.01" className={inputCls + ' py-2 text-sm'} value={formData.pricing.pass.weekly[v]}
                                onChange={e => updatePassPrice('weekly', v, Number(e.target.value))} />
                            </div>
                            <div>
                              <label className="text-xs text-gray-500 mb-1 block">Monthly Pass (₹)</label>
                              <input type="number" min="0" step="0.01" className={inputCls + ' py-2 text-sm'} value={formData.pricing.pass.monthly[v]}
                                onChange={e => updatePassPrice('monthly', v, Number(e.target.value))} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── Pricing & Slot Overrides ── */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
                <button type="button" onClick={() => setShowOverrides(p => !p)}
                  className="w-full flex items-center justify-between text-left">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-yellow-100 dark:bg-yellow-900 rounded-lg">
                      <Calendar className="h-6 w-6 text-yellow-600 dark:text-yellow-400" />
                    </div>
                    <div>
                      <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Pricing & Slot Overrides</h2>
                      <p className="text-sm text-gray-600 dark:text-gray-400">Override prices or spots for specific dates or days</p>
                    </div>
                  </div>
                  {showOverrides ? <ChevronUp className="h-5 w-5 text-gray-500" /> : <ChevronDown className="h-5 w-5 text-gray-500" />}
                </button>

                {showOverrides && (
                  <div className="mt-6 space-y-6">
                    {/* Pricing Overrides */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-medium text-gray-900 dark:text-white">Pricing Overrides</h3>
                        <button type="button" onClick={addPricingOverride}
                          className="flex items-center gap-1 text-sm text-red-600 dark:text-red-400 hover:underline">
                          <Plus className="h-4 w-4" /> Add
                        </button>
                      </div>

                      {formData.pricingOverrides.map((override, idx) => (
                        <div key={idx} className="border border-gray-200 dark:border-gray-600 rounded-xl p-4 mb-3">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Override #{idx + 1}</span>
                            <button type="button" onClick={() => removePricingOverride(idx)} className="text-red-500 hover:text-red-700">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-gray-500 mb-1 block">Type</label>
                              <select className={inputCls + ' py-2 text-sm'} value={override.type}
                                onChange={e => updatePricingOverride(idx, 'type', e.target.value as any)}>
                                <option value="date_range">Date Range</option>
                                <option value="day_of_week">Day of Week</option>
                              </select>
                            </div>

                            {override.type === 'date_range' && (
                              <>
                                <div>
                                  <label className="text-xs text-gray-500 mb-1 block">Start</label>
                                  <input type="datetime-local" className={inputCls + ' py-2 text-sm'} value={override.startDateTime || ''}
                                    onChange={e => updatePricingOverride(idx, 'startDateTime', e.target.value)} />
                                </div>
                                <div>
                                  <label className="text-xs text-gray-500 mb-1 block">End</label>
                                  <input type="datetime-local" className={inputCls + ' py-2 text-sm'} value={override.endDateTime || ''}
                                    onChange={e => updatePricingOverride(idx, 'endDateTime', e.target.value)} />
                                </div>
                              </>
                            )}

                            {override.type === 'day_of_week' && (
                              <div className="md:col-span-2">
                                <label className="text-xs text-gray-500 mb-1 block">Days</label>
                                <div className="flex flex-wrap gap-2">
                                  {DAYS_OF_WEEK.map((day, di) => (
                                    <label key={di}
                                      className={`px-3 py-1 rounded-full text-sm cursor-pointer border transition-all ${(override.daysOfWeek || []).includes(di) ? 'bg-red-500 text-white border-red-500' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300'}`}>
                                      <input type="checkbox" className="hidden"
                                        checked={(override.daysOfWeek || []).includes(di)}
                                        onChange={e => {
                                          const days = override.daysOfWeek || [];
                                          updatePricingOverride(idx, 'daysOfWeek', e.target.checked ? [...days, di] : days.filter(d => d !== di));
                                        }} />
                                      {day}
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Slot Overrides */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="font-medium text-gray-900 dark:text-white">Slot Overrides</h3>
                        <button type="button" onClick={addSlotOverride}
                          className="flex items-center gap-1 text-sm text-red-600 dark:text-red-400 hover:underline">
                          <Plus className="h-4 w-4" /> Add
                        </button>
                      </div>

                      {formData.slotOverrides.map((override, idx) => (
                        <div key={idx} className="border border-gray-200 dark:border-gray-600 rounded-xl p-4 mb-3">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Slot Override #{idx + 1}</span>
                            <button type="button" onClick={() => removeSlotOverride(idx)} className="text-red-500 hover:text-red-700">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs text-gray-500 mb-1 block">Type</label>
                              <select className={inputCls + ' py-2 text-sm'} value={override.type}
                                onChange={e => updateSlotOverride(idx, 'type', e.target.value as any)}>
                                <option value="date_range">Date Range</option>
                                <option value="day_of_week">Day of Week</option>
                              </select>
                            </div>

                            <div>
                              <label className="text-xs text-gray-500 mb-1 block">Total Spots</label>
                              <input type="number" min="1" className={inputCls + ' py-2 text-sm'} value={override.totalSpots}
                                onChange={e => updateSlotOverride(idx, 'totalSpots', Number(e.target.value))} />
                            </div>

                            {override.type === 'date_range' && (
                              <>
                                <div>
                                  <label className="text-xs text-gray-500 mb-1 block">Start</label>
                                  <input type="datetime-local" className={inputCls + ' py-2 text-sm'} value={override.startDateTime || ''}
                                    onChange={e => updateSlotOverride(idx, 'startDateTime', e.target.value)} />
                                </div>
                                <div>
                                  <label className="text-xs text-gray-500 mb-1 block">End</label>
                                  <input type="datetime-local" className={inputCls + ' py-2 text-sm'} value={override.endDateTime || ''}
                                    onChange={e => updateSlotOverride(idx, 'endDateTime', e.target.value)} />
                                </div>
                              </>
                            )}

                            {override.type === 'day_of_week' && (
                              <div className="md:col-span-2">
                                <label className="text-xs text-gray-500 mb-1 block">Days</label>
                                <div className="flex flex-wrap gap-2">
                                  {DAYS_OF_WEEK.map((day, di) => (
                                    <label key={di}
                                      className={`px-3 py-1 rounded-full text-sm cursor-pointer border transition-all ${(override.daysOfWeek || []).includes(di) ? 'bg-red-500 text-white border-red-500' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300'}`}>
                                      <input type="checkbox" className="hidden"
                                        checked={(override.daysOfWeek || []).includes(di)}
                                        onChange={e => {
                                          const days = override.daysOfWeek || [];
                                          updateSlotOverride(idx, 'daysOfWeek', e.target.checked ? [...days, di] : days.filter(d => d !== di));
                                        }} />
                                      {day}
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* ── Amenities ── */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                    <Shield className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Amenities</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Select available features</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {amenitiesOptions.map((amenity) => {
                    const IconComponent = amenity.icon;
                    const checked = formData.amenities.includes(amenity.id);
                    return (
                      <label key={amenity.id}
                        className={`relative flex flex-col items-center p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 ${checked ? 'border-red-500 bg-red-50 dark:bg-red-900/20' : 'border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 hover:border-gray-300'}`}>
                        <input type="checkbox" className="absolute opacity-0" checked={checked}
                          onChange={(e) => {
                            const newAmenities = e.target.checked ? [...formData.amenities, amenity.id] : formData.amenities.filter(a => a !== amenity.id);
                            setField('amenities', newAmenities);
                          }} />
                        <IconComponent className={`h-8 w-8 mb-2 ${checked ? amenity.color : 'text-gray-400'}`} />
                        <span className={`text-sm font-medium text-center ${checked ? 'text-gray-900 dark:text-white' : 'text-gray-600 dark:text-gray-400'}`}>
                          {amenity.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {errors.amenities && <div className={errorCls}>{errors.amenities}</div>}
              </div>

              {/* ── Photos ── */}
              <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2 bg-purple-100 dark:bg-purple-900 rounded-lg">
                    <Upload className="h-6 w-6 text-purple-600 dark:text-purple-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Photos</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Upload clear images of the parking space</p>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row gap-6">
                  <label className="flex flex-col items-center justify-center w-32 h-32 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-2xl cursor-pointer hover:border-red-400 transition-colors flex-shrink-0">
                    <Upload className="h-8 w-8 text-gray-400 mb-2" />
                    <span className="text-sm text-gray-500 dark:text-gray-400 text-center px-2">Choose Photos</span>
                    {formData.photos && formData.photos.length > 0 && (
                      <div className="mt-2 text-xs text-gray-700 dark:text-gray-200 text-center px-1">
                        {formData.photos.length === 1 ? (formData.photos[0] as File).name : `${formData.photos.length} files`}
                      </div>
                    )}
                    <input type="file" multiple accept="image/*" className="hidden"
                      onChange={e => { setField('photos', e.currentTarget.files); }} />
                  </label>

                  <div className="flex-1">
                    <div className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-1">Selected Photos</div>
                    <div className="min-h-[56px]">
                      {(!formData.photos || formData.photos.length === 0) ? (
                        <span className="italic text-sm text-gray-500">No photos chosen</span>
                      ) : (
                        <div className="grid grid-cols-1 gap-2">
                          {Array.from(formData.photos).map((f, i) => (
                            <div key={i} className="text-sm text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded">
                              {(f as File).name}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {errors.photos && <div className={errorCls}>{errors.photos}</div>}
                  </div>
                </div>
              </div>

              {/* Submit */}
              <div className="flex justify-end">
                <button type="submit"
                  className="px-8 py-4 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200">
                  {t('registerSpacePage.submitBtn')}
                </button>
              </div>
            </form>
          </div>

          {/* ── Right: Map & Tips ── */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
              <div className="p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-red-100 dark:bg-red-900 rounded-lg">
                    <MapPin className="h-6 w-6 text-red-600 dark:text-red-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Location</h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Pin your exact parking location</p>
                  </div>
                </div>

                <div className="h-80 rounded-xl overflow-hidden mb-4 bg-gray-100 dark:bg-gray-700">
                  <Map
                    {...viewport}
                    onMove={(evt) => setViewport(evt.viewState)}
                    onClick={async (evt: any) => {
                      const { longitude, latitude } = extractFromMapEvent(evt);
                      if (!isNaN(latitude) && !isNaN(longitude)) {
                        setMarkerPosition({ latitude, longitude });
                        try {
                          const loc = await reverseGeocode(latitude, longitude);
                          setFormData(prev => ({ ...prev, street: loc.street || '', city: loc.city || '', state: loc.state || '', zipCode: loc.zipCode || '', country: loc.country || '' }));
                          setErrors(prev => ({ ...prev, location: '', street: '', city: '', state: '', zipCode: '', country: '' }));
                        } catch {
                          toast.info('Pinned location set; address lookup failed.');
                        }
                      }
                    }}
                    mapboxAccessToken="pk.eyJ1IjoicGFya2Vhc2UxIiwiYSI6ImNtNGN1M3pmZzBkdWoya3M4OGFydjgzMzUifQ.wbsW51a7zFMq0yz0SeV6_A"
                    style={{ width: '100%', height: '100%' }}
                    mapStyle="mapbox://styles/mapbox/streets-v11"
                  >
                    {!isNaN(markerPosition.latitude) && !isNaN(markerPosition.longitude) && (
                      <Marker latitude={markerPosition.latitude} longitude={markerPosition.longitude} draggable
                        onDragEnd={async (evt: any) => {
                          const { longitude, latitude } = extractFromMapEvent(evt);
                          if (!isNaN(latitude) && !isNaN(longitude)) {
                            setMarkerPosition({ latitude, longitude });
                            try {
                              const loc = await reverseGeocode(latitude, longitude);
                              setFormData(prev => ({ ...prev, street: loc.street || '', city: loc.city || '', state: loc.state || '', zipCode: loc.zipCode || '', country: loc.country || '' }));
                              setErrors(prev => ({ ...prev, location: '', street: '', city: '', state: '', zipCode: '', country: '' }));
                            } catch {
                              toast.info('Pinned location set; address lookup failed.');
                            }
                          }
                        }}>
                        <div className="relative">
                          <div className="animate-ping absolute -inset-1 bg-red-400 rounded-full opacity-75"></div>
                          <MapPin className="h-8 w-8 text-red-600 relative" fill="currentColor" />
                        </div>
                      </Marker>
                    )}
                  </Map>
                </div>

                {errors.location && <div className={errorCls + ' mb-2'}>{errors.location}</div>}

                <LocationSearchBox onLocationSelect={handleLocationSelect} onGoToCurrentLocation={handleGoToCurrentLocation} />

                <div className="grid grid-cols-1 gap-4 mt-4">
                  <input type="text" required className={inputCls} value={formData.street}
                    onChange={e => { setFormData(p => ({ ...p, street: e.target.value })); setErrors(p => ({ ...p, street: '' })); }}
                    placeholder="Street Address" />
                  {errors.street && <div className={errorCls}>{errors.street}</div>}

                  <div className="grid grid-cols-2 gap-4">
                    <input type="text" required className={inputCls} value={formData.city}
                      onChange={e => { setFormData(p => ({ ...p, city: e.target.value })); setErrors(p => ({ ...p, city: '' })); }}
                      placeholder="City" />
                    <input type="text" required className={inputCls} value={formData.state}
                      onChange={e => { setFormData(p => ({ ...p, state: e.target.value })); setErrors(p => ({ ...p, state: '' })); }}
                      placeholder="State" />
                  </div>
                  {(errors.city || errors.state) && <div className={errorCls}>{errors.city || errors.state}</div>}

                  <div className="grid grid-cols-2 gap-4">
                    <input type="text" required className={inputCls} value={formData.zipCode}
                      onChange={e => { setFormData(p => ({ ...p, zipCode: e.target.value })); setErrors(p => ({ ...p, zipCode: '' })); }}
                      placeholder="ZIP Code" />
                    <input type="text" required className={inputCls} value={formData.country}
                      onChange={e => { setFormData(p => ({ ...p, country: e.target.value })); setErrors(p => ({ ...p, country: '' })); }}
                      placeholder="Country" />
                  </div>
                  {(errors.zipCode || errors.country) && <div className={errorCls}>{errors.zipCode || errors.country}</div>}
                </div>
              </div>
            </div>

            {/* Tips */}
            <div className="bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-2xl shadow-lg border border-blue-200 dark:border-blue-800 p-6">
              <h3 className="font-semibold text-blue-900 dark:text-blue-100 mb-3 flex items-center gap-2">
                <Info className="h-5 w-5" /> Pro Tips for Success
              </h3>
              <ul className="space-y-2 text-sm text-blue-800 dark:text-blue-200">
                {[
                  'Use high-quality photos showing entrance and parking layout',
                  'Set competitive prices with occasional discounts to attract customers',
                  'Be accurate about availability to maintain good ratings',
                  'Highlight unique amenities to stand out from competitors',
                  'Add hourly slabs for accurate time-based pricing per vehicle type',
                ].map((tip, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Star className="h-4 w-4 mt-0.5 flex-shrink-0" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}