// src/services/parking.service.ts
import api from '../utils/api';
import { ParkingSpace } from '../types/parking';

export const parkingService = {
  /**
   * Get nearby parking spaces based on location. (Legacy non-paginated - fetches up to 1000)
   */
  async getNearbySpaces(
    lat?: number | null,
    lng?: number | null,
    startTime?: string | null,
    endTime?: string | null,
    onlyAvailable?: boolean,
    vehicleType?: string | null,
    parkingType?: string | null
  ) {
    const res = await this.getNearbySpacesPaginated(lat, lng, startTime, endTime, onlyAvailable, vehicleType, 1, 1000, parkingType);
    return res.data;
  },

  /**
   * Get nearby parking spaces based on location. (Paginated)
   */
  async getNearbySpacesPaginated(
    lat?: number | null,
    lng?: number | null,
    startTime?: string | null,
    endTime?: string | null,
    onlyAvailable?: boolean,
    vehicleType?: string | null,
    page?: number,
    limit?: number,
    parkingType?: string | null
  ) {
    // If lat/lng are not provided, delegate to getAllSpacesPaginated
    if (lat == null || lng == null) {
      return this.getAllSpacesPaginated(startTime, endTime, onlyAvailable, vehicleType, page, limit, parkingType);
    }

    const params = new URLSearchParams({
      lat: lat.toString(),
      lng: lng.toString(),
    });

    if (startTime) params.set('startTime', startTime);
    if (endTime) params.set('endTime', endTime);
    if (onlyAvailable) params.set('onlyAvailable', 'true');
    if (vehicleType) params.set('vehicleType', vehicleType);
    if (parkingType && parkingType !== 'all') params.set('parkingType', parkingType);
    if (page) params.set('page', page.toString());
    if (limit) params.set('limit', limit.toString());

    const url = `/parking?${params.toString()}`;
    const response = await api.get<{ data: ParkingSpace[], total: number, page: number, limit: number, totalPages: number }>(url);
    return response.data;
  },

  /**
   * Get all parking spaces (non-geo). (Legacy non-paginated - fetches up to 1000)
   */
  async getAllSpaces(
    startTime?: string | null,
    endTime?: string | null,
    onlyAvailable?: boolean,
    vehicleType?: string | null,
    parkingType?: string | null
  ) {
    const res = await this.getAllSpacesPaginated(startTime, endTime, onlyAvailable, vehicleType, 1, 1000, parkingType);
    return res.data;
  },

  /**
   * Get all parking spaces (non-geo). (Paginated)
   */
  async getAllSpacesPaginated(
    startTime?: string | null,
    endTime?: string | null,
    onlyAvailable?: boolean,
    vehicleType?: string | null,
    page?: number,
    limit?: number,
    parkingType?: string | null
  ) {
    const params = new URLSearchParams();
    if (startTime) params.set('startTime', startTime);
    if (endTime) params.set('endTime', endTime);
    if (onlyAvailable) params.set('onlyAvailable', 'true');
    if (vehicleType) params.set('vehicleType', vehicleType);
    if (parkingType && parkingType !== 'all') params.set('parkingType', parkingType);
    if (page) params.set('page', page.toString());
    if (limit) params.set('limit', limit.toString());

    const url = params.toString() ? `/parking?${params.toString()}` : '/parking';
    const response = await api.get<{ data: ParkingSpace[], total: number, page: number, limit: number, totalPages: number }>(url);
    return response.data;
  },

  /**
   * Filter parking spaces by vehicle type (all, car, bike, heavy).
   */
  async filterSpacesByVehicle(
    vehicleType: 'all' | 'car' | 'bike' | 'heavy',
    lat?: number | null,
    lng?: number | null
  ) {
    const v = vehicleType === 'all' ? null : vehicleType;
    if (lat != null && lng != null) {
      return this.getNearbySpaces(lat, lng, null, null, false, v);
    }
    return this.getAllSpaces(null, null, false, v);
  },

  // Register a parking space (FormData, with photos)
  async registerSpaceFormData(data: FormData) {
    const token = localStorage.getItem('token');
    const response = await api.post('/parking', data, {
      headers: {
        Authorization: `Bearer ${token}`,
        // Let browser set Content-Type for FormData
      },
    });
    return response.data;
  },

  // Register a parking space (JSON, no photos)
  async registerSpaceJSON(payload: any) {
    const token = localStorage.getItem('token');
    const response = await api.post('/parking', payload, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    return response.data;
  },

  // Convenience wrapper: decides FormData vs JSON
  async registerSpace(data: FormData | Record<string, any>) {
    if (data instanceof FormData) {
      return this.registerSpaceFormData(data);
    } else {
      return this.registerSpaceJSON(data);
    }
  },

  // Get user's own parking spaces
  async getMySpaces() {
    const response = await api.get('/parking/my-spaces');
    return response.data;
  },

  // Get a specific parking space by ID
  async getSpaceById(id: string) {
    const response = await api.get(`/parking/${id}`);
    return response.data;
  },

  // Get filtered parking spaces based on optional amenities (no radius)
  async getFilteredSpaces({
    lat,
    lng,
    amenities,
  }: {
    lat: number;
    lng: number;
    amenities?: string[];
  }) {
    const params = new URLSearchParams({
      lat: lat.toString(),
      lng: lng.toString(),
    });

    if (amenities && amenities.length > 0) params.set('amenities', amenities.join(','));

    const response = await api.get<ParkingSpace[]>(`/parking/filter?${params.toString()}`);
    return response.data;
  },

  // Toggle per-space online status
  async toggleOnline(spaceId: string, isOnline: boolean) {
    const response = await api.patch(`/parking/${spaceId}/online`, { isOnline });
    return response.data;
  },
   // Update parking slots
  async updateSlots(spaceId: string, totalSpots: number) {
    const response = await api.patch(`/parking/${spaceId}/slots`, { totalSpots });
    return response.data;
  },  

  // Update walk-in reserve percent
  async updateReservePercent(spaceId: string, walkInReservePercent: number) {
    const response = await api.patch(`/parking/${spaceId}/reserve`, { walkInReservePercent });
    return response.data;
  },

  // Soft-delete a parking space
  async deleteSpace(spaceId: string) {
    const response = await api.delete(`/parking/${spaceId}`);
    return response.data;
  },

  /**
   * Initiate a Razorpay payment for a booking.
   * - bookingId: id of the booking created on backend
   * - amount: amount in INR (number). Backend expects amount and creates order.
   *
   * Returns: { orderId, amount, currency } (whatever backend/razorpay order returns)
   */
  async initiatePayment(bookingId: string, amount: number) {
    const token = localStorage.getItem('token');
    const response = await api.post(
      '/payment/initiate-payment',
      { bookingId, amount },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  },

  /**
   * Initiate a Cashfree payment for a booking.
   * Returns: { orderId, paymentSessionId, amount, currency }
   */
  async initiateCashfreePayment(bookingId: string, amount?: number) {
    const token = localStorage.getItem('token');
    const response = await api.post(
      '/payment/cashfree-initiate',
      { bookingId, amount },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data;
  },

  /**
   * Verify Cashfree payment after checkout
   */
  async verifyCashfreePayment(payload: {
    bookingId: string;
    orderId: string;
    extend?: boolean;
    fine?: boolean;
    couponId?: string;
    discount?: number;
    vehicleNumber?: string;
  }) {
    const token = localStorage.getItem('token');
    const response = await api.post('/payment/cashfree-verify', payload, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    return response.data;
  },

  /**
   * Hold a slot temporarily before booking/payment
   */
  async holdSlot(parkingSpace: string, vehicleType: string, startTime: string, endTime: string, slotId?: string | null) {
    const token = localStorage.getItem('token');
    const response = await api.post(
      '/booking/hold-slot',
      { parkingSpaceId: parkingSpace, vehicleType, startTime, endTime, ...(slotId ? { slotId } : {}) },
      {
        headers: { Authorization: `Bearer ${token}` }
      }
    );
    return response.data;
  },

  /**
   * Release a previously held slot
   */
  async releaseSlot(reservationId: string) {
    const token = localStorage.getItem('token');
    const response = await api.delete(
      `/booking/hold-slot/${reservationId}`,
      {
        headers: { Authorization: `Bearer ${token}` }
      }
    );
    return response.data;
  },

  /**
   * Verify a Razorpay payment after checkout.
   * Payload must include: bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature
   *
   * Backend responds with booking and updated parking object (use parking to update UI counts).
   */
  async verifyPayment(payload: {
    bookingId: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const token = localStorage.getItem('token');
    const response = await api.post('/payment/verify-payment', payload, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    return response.data;
  },

  /**
   * Fetch availability summary for a single parking space.
   * Useful after verifyPayment or as a polling fallback to refresh the spot count.
   * Backend should return at least { availableSpots, totalSpots } in the parking object.
   */
  async getAvailability(spaceId: string) {
    const response = await api.get(`/parking/${spaceId}`);
    return response.data;
  },

  // Seller dashboard: create walk-in booking for an on-site customer
  async createSellerWalkInBooking(payload: {
    parkingSpaceId: string;
    customerName?: string;
    mobileNumber: string;
    startTime: string;
    endTime: string;
    vehicleNumber?: string;
    vehicleType?: string;
    vehicleModel?: string;
    chassisNumber?: string;
    paymentMode?: 'pay_in' | 'pay_out';
    autoGenerateOtp?: boolean;
  }) {
    const response = await api.post('/booking/seller/walk-in', payload);
    return response.data;
  },
};

export default parkingService;
