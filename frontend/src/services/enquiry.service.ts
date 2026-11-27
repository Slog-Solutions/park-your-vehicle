import api from '../utils/api';

export type EnquiryType = 'seller' | 'buyer';
export type EnquiryStatus = 'new' | 'in_review' | 'resolved' | 'closed';
export type EnquiryPriority = 'low' | 'medium' | 'high' | 'urgent';
export type EnquirySource = 'main_page' | 'navbar' | 'seller_home' | 'help_page' | 'enquiry_page';

export interface EnquiryHistoryItem {
  action: string;
  performedBy?: {
    userId?: string | null;
    userName?: string | null;
    role?: string | null;
  };
  fromStatus?: string | null;
  toStatus?: string | null;
  details?: string | null;
  timestamp: string;
}

export interface EnquiryItem {
  _id: string;
  enquiryNumber: string;
  enquiryType: EnquiryType;
  category: string;
  name: string;
  email: string;
  phone?: string;
  city?: string;
  referenceId?: string;
  subject: string;
  message: string;
  status: EnquiryStatus;
  priority: EnquiryPriority;
  userId?: {
    _id: string;
    name?: string;
    email?: string;
    phone?: string;
    role?: string;
    kycStatus?: string;
  } | string | null;
  userRole?: string;
  source?: EnquirySource;
  adminNotes?: string;
  resolutionSummary?: string;
  reviewedBy?: {
    userId?: string | null;
    userName?: string | null;
    role?: string | null;
  };
  resolvedAt?: string | null;
  history?: EnquiryHistoryItem[];
  createdAt: string;
  updatedAt: string;
}

export interface EnquirySummary {
  total: number;
  sellerCount: number;
  buyerCount: number;
  newCount: number;
  inReviewCount: number;
  resolvedCount: number;
  closedCount: number;
  sellerNewCount: number;
  buyerNewCount: number;
}

export interface CreateEnquiryPayload {
  enquiryType: EnquiryType;
  category: string;
  name: string;
  email: string;
  phone?: string;
  city?: string;
  referenceId?: string;
  subject: string;
  message: string;
  priority?: EnquiryPriority;
  source?: EnquirySource;
}

export interface ListEnquiriesParams {
  page?: number;
  limit?: number;
  enquiryType?: 'all' | EnquiryType;
  status?: 'all' | EnquiryStatus;
  priority?: 'all' | EnquiryPriority;
  category?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface ListEnquiriesResponse {
  success: boolean;
  enquiries: EnquiryItem[];
  summary: EnquirySummary;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export const SELLER_CATEGORIES = [
  { value: 'first_enquiry', label: 'First Enquiry / Become a Host' },
  { value: 'onboarding_kyc', label: 'Space Listing & KYC Verification' },
  { value: 'payout_settlement', label: 'Payouts, Wallet & Commission' },
  { value: 'booking_operations', label: 'Walk-ins, Slots & Customer Issues' },
  { value: 'technical_issue', label: 'Seller App / Dashboard Technical Issue' },
  { value: 'general', label: 'Anything Else / General Seller Enquiry' },
] as const;

export const BUYER_CATEGORIES = [
  { value: 'booking_issue', label: 'Booking & Slot Availability Issue' },
  { value: 'payment_refund', label: 'Payment, Double Charge or Refund' },
  { value: 'parking_access', label: 'Parking Entry, Gate or Host Issue' },
  { value: 'account_vehicle', label: 'Account, Login or Vehicle Issue' },
  { value: 'technical_issue', label: 'App / Website Technical Issue' },
  { value: 'general', label: 'Other Buyer Enquiry' },
] as const;

export const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  [...SELLER_CATEGORIES, ...BUYER_CATEGORIES].map((c) => [c.value, c.label])
);

export const enquiryService = {
  async submitEnquiry(payload: CreateEnquiryPayload) {
    const res = await api.post<{ success: boolean; message: string; enquiry: EnquiryItem }>('/enquiries', payload);
    return res.data;
  },

  async getMyEnquiries() {
    const res = await api.get<{ success: boolean; enquiries: EnquiryItem[] }>('/enquiries/mine');
    return res.data;
  },

  async listAdminEnquiries(params: ListEnquiriesParams = {}) {
    const res = await api.get<ListEnquiriesResponse>('/enquiries', { params });
    return res.data;
  },

  async getAdminEnquiryById(id: string) {
    const res = await api.get<{ success: boolean; enquiry: EnquiryItem }>(`/enquiries/${id}`);
    return res.data;
  },

  async updateAdminEnquiry(
    id: string,
    payload: {
      status?: EnquiryStatus;
      priority?: EnquiryPriority;
      adminNotes?: string;
      resolutionSummary?: string;
    }
  ) {
    const res = await api.patch<{ success: boolean; message: string; enquiry: EnquiryItem }>(`/enquiries/${id}`, payload);
    return res.data;
  },

  async deleteAdminEnquiry(id: string) {
    const res = await api.delete<{ success: boolean; message: string }>(`/enquiries/${id}`);
    return res.data;
  },
};
