import api from '../utils/api';
import type { Level, PublishedSlot, SlotMode } from '../components/parking-layout/types';
import type { Counts, RegisteredCapacity } from '../components/parking-layout/CapacityBar';

export interface CapacityCheck {
  registered: RegisteredCapacity;
  designed: Counts & { total: number };
  mismatches: { vehicleType: string; registered: number; designed: number }[];
}

const unwrap = <T,>(res: any): T => res.data.data as T;

export interface DraftLayout {
  spaceId: string;
  title: string;
  slotMode: SlotMode;
  capacity: RegisteredCapacity;
  levels: Level[];
  draftUpdatedAt: string | null;
  publishedVersion: number;
  publishedAt: string | null;
}

export interface PublishPreview {
  problems: string[];
  capacity: CapacityCheck;
  conflicts: {
    slotId: string;
    code: string;
    reason: 'removed' | 'vehicleTypeChanged';
    activeHolds: number;
    bookings: { bookingId: string; vehicleNumber: string | null; customerName: string | null; status: string; startTime: string; endTime: string | null }[];
  }[];
  totals: Record<string, number>;
  added: number;
  removed: number;
  total: number;
}

export interface PublishedLayout {
  spaceId: string;
  title?: string;
  slotMode: SlotMode;
  publishedVersion?: number;
  levels: Level[];
  slots: PublishedSlot[];
}

export interface LiveSlot extends Omit<PublishedSlot, 'groupId' | 'index'> {
  status: 'free' | 'occupied' | 'booked' | 'arriving' | 'overdue' | 'blocked';
  booking: null | {
    bookingId: string;
    customerName: string | null;
    vehicleNumber: string | null;
    contactNumber: string | null;
    vehicleType: string;
    vehicleModel: string;
    status: string;
    bookingType: string;
    paymentStatus: string;
    startTime: string;
    endTime: string | null;
    isPass: boolean;
  };
  block: null | { id: string; start: string; end: string; reason: string | null };
}

export interface LiveStatus {
  at: string;
  slotMode: SlotMode;
  summary: { total: number; free: number; occupied: number; overdue: number; blocked: number; arriving: number };
  unassignedBookings: number;
  slots: LiveSlot[];
}

export interface TimelineRow extends PublishedSlot {
  bookings: (NonNullable<LiveSlot['booking']> & { start: string; end: string })[];
  blocks: { id: string; start: string; end: string; reason: string | null }[];
}

export const layoutService = {
  getDraft: async (spaceId: string) => unwrap<DraftLayout>(await api.get(`parking/${spaceId}/layout`)),
  saveDraft: async (spaceId: string, levels: Level[]) =>
    unwrap<{ draftUpdatedAt: string }>(await api.put(`parking/${spaceId}/layout`, { levels })),
  preview: async (spaceId: string) => unwrap<PublishPreview>(await api.get(`parking/${spaceId}/layout/preview`)),
  publish: async (spaceId: string, slotMode: 'manual' | 'auto', confirmCapacityChange = false) =>
    unwrap<{ publishedVersion: number; total: number; totals: Counts; slotMode: SlotMode }>(
      await api.post(`parking/${spaceId}/layout/publish`, { slotMode, confirmCapacityChange })
    ),
  setSlotMode: async (spaceId: string, slotMode: SlotMode) =>
    unwrap<{ slotMode: SlotMode }>(await api.patch(`parking/${spaceId}/slot-mode`, { slotMode })),

  getPublished: async (spaceId: string) => unwrap<PublishedLayout>(await api.get(`parking/${spaceId}/layout/published`)),
  availability: async (spaceId: string, start: string, end: string, vehicleType?: string) =>
    unwrap<{ slotMode: SlotMode; slots: (PublishedSlot & { status: 'free' | 'taken' | 'other' })[] }>(
      await api.get(`parking/${spaceId}/slots/availability`, { params: { start, end, vehicleType } })
    ),

  live: async (spaceId: string, at?: string) =>
    unwrap<LiveStatus>(await api.get(`parking/${spaceId}/slots/live`, { params: at ? { at } : {} })),
  timeline: async (spaceId: string, date: string) =>
    unwrap<{ dayStart: string; dayEnd: string; slots: TimelineRow[] }>(
      await api.get(`parking/${spaceId}/slots/timeline`, { params: { date } })
    ),
  block: async (spaceId: string, slotId: string, body: { start: string; end: string; reason?: string }) =>
    unwrap(await api.post(`parking/${spaceId}/slots/${slotId}/blocks`, body)),
  unblock: async (spaceId: string, blockId: string) =>
    unwrap(await api.delete(`parking/${spaceId}/slots/blocks/${blockId}`)),
  moveBooking: async (bookingId: string, slotId: string) =>
    unwrap<{ bookingId: string; slot: any }>(await api.patch(`booking/${bookingId}/slot`, { slotId })),
};

export const errMsg = (e: any, fallback = 'Something went wrong') =>
  e?.response?.data?.message || e?.message || fallback;
