// frontend/e2e/helpers/mock-data.ts

export const mockBuyerUser = {
  id: 'usr_buyer_123',
  _id: 'usr_buyer_123',
  name: 'Rahul Sharma',
  email: 'rahul.sharma@example.com',
  isVerified: true,
  kycCompleted: true,
  phoneVerified: true,
  role: 'buyer',
  termsAccepted: true,
  isAdharNumberGiven: true,
  userAddressStatus: true,
  isAdmin: false,
  isPolice: false,
  isSuperAdmin: false,
};

export const mockSellerUser = {
  id: 'usr_seller_456',
  _id: 'usr_seller_456',
  name: 'Amit Patel',
  email: 'amit.patel@example.com',
  isVerified: true,
  kycCompleted: true,
  phoneVerified: true,
  role: 'seller',
  termsAccepted: true,
  isAdharNumberGiven: true,
  userAddressStatus: true,
  isAdmin: false,
  isPolice: false,
  isSuperAdmin: false,
};

export const mockOperatorUser = {
  id: 'op_789',
  _id: 'op_789',
  name: 'Suresh Kumar',
  username: 'op_suresh',
  role: 'operator',
  permissions: ['checkin', 'checkout', 'dashboard'],
  mustChangePassword: false,
  termsAccepted: true,
  seller: { id: 'usr_seller_456', name: 'Amit Patel' },
};

export const mockPendingTermsUser = {
  ...mockBuyerUser,
  id: 'usr_terms_pending',
  _id: 'usr_terms_pending',
  termsAccepted: false,
};

export const mockPendingRoleUser = {
  ...mockBuyerUser,
  id: 'usr_role_pending',
  _id: 'usr_role_pending',
  role: 'none',
  termsAccepted: true,
};

export const mockVehicles = [
  {
    _id: 'veh_001',
    id: 'veh_001',
    make: 'Hyundai',
    model: 'Creta',
    vehicleType: 'fourWheeler',
    licensePlate: 'KA01AB1234',
    chassisNumber: 'CHAS1234567890',
    registrationDate: '2023-01-15',
  },
  {
    _id: 'veh_002',
    id: 'veh_002',
    make: 'Royal Enfield',
    model: 'Classic 350',
    vehicleType: 'twoWheeler',
    licensePlate: 'DL04CD5678',
    chassisNumber: 'CHAS9876543210',
    registrationDate: '2022-06-20',
  },
];

export const mockSingleParkingSpace = {
  _id: 'park_indiranagar_01',
  id: 'park_indiranagar_01',
  name: 'Indiranagar Metro Safe Park',
  title: 'Indiranagar Metro Safe Park',
  description: 'Covered, secure parking facility 100m from Indiranagar Metro Station. 24/7 CCTV surveillance and EV charging.',
  status: 'approved',
  isOnline: true,
  isExpired: false,
  totalSpots: 50,
  availableSpots: 18,
  rating: 4.8,
  pricePerHour: 40,
  priceParking: 40,
  discount: 10,
  amenities: ['CCTV', 'Covered', 'EV Charging', 'Security Guard', 'Wheelchair Access'],
  photos: [
    'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=800',
    'https://images.unsplash.com/photo-1590674899484-d5640e854abe?w=800',
  ],
  address: {
    street: '100 Feet Road, HAL 2nd Stage',
    city: 'Bengaluru',
    state: 'Karnataka',
    zipCode: '560038',
    country: 'India',
  },
  location: {
    type: 'Point',
    coordinates: [77.6413, 12.9784],
  },
  vehicleSpots: {
    twoWheeler: 20,
    fourWheeler: 25,
    heavyWheeler: 5,
  },
  availableVehicleSpots: {
    twoWheeler: 8,
    fourWheeler: 9,
    heavyWheeler: 1,
  },
  pricing: {
    hourly: {
      twoWheeler: {
        slabs: [
          { _id: 'slab_2w_1', fromHour: 0, toHour: 2, price: 20, type: 'fixed' },
          { _id: 'slab_2w_2', fromHour: 2, toHour: 5, price: 15, type: 'per_hour' },
          { _id: 'slab_2w_3', fromHour: 5, toHour: 12, price: 12, type: 'per_hour' },
        ],
      },
      fourWheeler: {
        slabs: [
          { _id: 'slab_4w_1', fromHour: 0, toHour: 2, price: 50, type: 'fixed' },
          { _id: 'slab_4w_2', fromHour: 2, toHour: 5, price: 40, type: 'per_hour' },
          { _id: 'slab_4w_3', fromHour: 5, toHour: 12, price: 35, type: 'per_hour' },
        ],
      },
      heavyWheeler: {
        slabs: [
          { _id: 'slab_hv_1', fromHour: 0, toHour: 2, price: 100, type: 'fixed' },
          { _id: 'slab_hv_2', fromHour: 2, toHour: 5, price: 80, type: 'per_hour' },
        ],
      },
    },
    day: {
      twoWheeler: 120,
      fourWheeler: 350,
      heavyWheeler: 700,
    },
  },
};

export const mockParkingSpacesList = [
  mockSingleParkingSpace,
  {
    _id: 'park_koramangala_02',
    id: 'park_koramangala_02',
    name: 'Koramangala 5th Block Smart Hub',
    title: 'Koramangala 5th Block Smart Hub',
    description: 'Multi-level parking near forum mall with automated barrier access.',
    status: 'approved',
    isOnline: true,
    isExpired: false,
    totalSpots: 35,
    availableSpots: 12,
    rating: 4.6,
    pricePerHour: 50,
    priceParking: 50,
    amenities: ['CCTV', 'Covered', 'Automated Barrier'],
    photos: ['https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=800'],
    address: {
      street: 'Jyoti Nivas College Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      zipCode: '560095',
    },
    location: {
      type: 'Point',
      coordinates: [77.6192, 12.9352],
    },
    vehicleSpots: { twoWheeler: 15, fourWheeler: 20, heavyWheeler: 0 },
    availableVehicleSpots: { twoWheeler: 5, fourWheeler: 7, heavyWheeler: 0 },
    pricing: {
      hourly: {
        fourWheeler: {
          slabs: [{ _id: 'slab_km_1', fromHour: 0, toHour: 2, price: 50, type: 'fixed' }],
        },
      },
    },
  },
];

export const mockQrImage =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="white"/><rect x="20" y="20" width="60" height="60" fill="black"/><rect x="120" y="20" width="60" height="60" fill="black"/><rect x="20" y="120" width="60" height="60" fill="black"/><rect x="40" y="40" width="20" height="20" fill="white"/><rect x="140" y="40" width="20" height="20" fill="white"/><rect x="40" y="140" width="20" height="20" fill="white"/><rect x="90" y="90" width="40" height="40" fill="black"/></svg>';

export const mockPendingPaymentBooking = {
  _id: 'book_pay_pending_001',
  id: 'book_pay_pending_001',
  parkingSpace: mockSingleParkingSpace,
  parkingSpaceId: mockSingleParkingSpace._id,
  startTime: new Date(Date.now() + 1800000).toISOString(),
  endTime: new Date(Date.now() + 9000000).toISOString(),
  status: 'confirmed',
  paymentStatus: 'pending',
  totalPrice: 130,
  baseAmount: 100,
  convenienceFee: 10,
  handlingFee: 5,
  gstAmount: 15,
  vehicleNumber: 'KA01AB1234',
  vehicleType: 'fourWheeler',
  vehicleModel: 'Hyundai Creta',
  contactNumber: '9876543210',
  createdAt: new Date().toISOString(),
};

export const mockBookingsList = [
  mockPendingPaymentBooking,
  {
    _id: 'book_902',
    id: 'book_902',
    parkingSpace: mockSingleParkingSpace,
    parkingSpaceId: mockSingleParkingSpace._id,
    startTime: new Date(Date.now() - 86400000).toISOString(),
    endTime: new Date(Date.now() - 79200000).toISOString(),
    status: 'completed',
    paymentStatus: 'paid',
    totalPrice: 50,
    vehicleNumber: 'DL04CD5678',
    vehicleType: 'twoWheeler',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
];
