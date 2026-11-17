import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import MyBookings from '../components/parking/MyBookings';
import hiLocale from '../locales/hi.json';

vi.mock('axios');
const mockedAxios = vi.mocked(axios, true);

vi.mock('../utils/api', () => ({
  default: {
    post: vi.fn().mockResolvedValue({ data: {} }),
    get: vi.fn().mockResolvedValue({ data: {} }),
  },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'buyer-user-1',
      _id: 'buyer-user-1',
      name: 'Mohit rawat',
    },
  }),
}));

vi.mock('socket.io-client', () => ({
  default: () => ({
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
  }),
}));

vi.mock('../bookingchat/services/api', () => ({
  fetchBookingChatUnreadSummary: vi.fn().mockResolvedValue({ data: {} }),
}));

vi.mock('../bookingchat/services/socket', () => ({
  getBookingChatSocket: () => ({
    on: vi.fn(),
    off: vi.fn(),
  }),
  onBookingChatUnread: () => vi.fn(),
}));

const mockBookings = [
  {
    _id: 'b1',
    chargesApplied: true,
    parkingSpace: {
      _id: 'sp1',
      title: 'Aakash Parking',
      address: {
        street: 'ISBT Flyover',
        city: 'Dehradun',
        postalCode: '248171',
      },
    },
    status: 'cancellation_pending',
    paymentStatus: 'paid',
    totalPrice: 7.68,
    baseAmount: 7.68,
    startTime: '2026-11-17T12:00:00.000Z',
    endTime: '2026-11-17T17:00:00.000Z',
    customerName: 'Mohit rawat',
    contactNumber: '9999999999',
    vehicleNumber: 'UK07AB1234',
    vehicleType: 'fourWheeler',
  },
  {
    _id: 'b2',
    chargesApplied: true,
    parkingSpace: {
      _id: 'sp2',
      title: 'dehradun t 1',
      address: {
        street: 'Clock Tower',
        city: 'Dehradun',
      },
    },
    status: 'cancelled',
    paymentStatus: 'paid',
    totalPrice: 15.0,
    startTime: '2026-11-16T17:30:00.000Z',
    endTime: '2026-11-17T17:30:00.000Z',
  },
  {
    _id: 'b3',
    chargesApplied: true,
    parkingSpace: {
      _id: 'sp3',
      title: 'Overdue Space',
      address: { city: 'Dehradun' },
    },
    status: 'overdue',
    paymentStatus: 'paid',
    totalPrice: 20.0,
    startTime: '2026-11-16T10:00:00.000Z',
    endTime: '2026-11-16T12:00:00.000Z',
  },
];

describe('MyBookings Localization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedAxios.get.mockResolvedValue({
      data: {
        bookings: mockBookings,
      },
    });
  });

  it('renders English strings by default', async () => {
    render(
      <MemoryRouter>
        <MyBookings />
      </MemoryRouter>
    );

    // Wait until cards are rendered
    expect(await screen.findByText('Aakash Parking')).toBeInTheDocument();

    // Filter tabs
    expect(screen.getByRole('button', { name: /^Overdue$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^All$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Upcoming$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Active$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Completed$/i })).toBeInTheDocument();

    // Check-in and Check-out
    expect(screen.getAllByText(/^Check-in$/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Check-out$/i).length).toBeGreaterThan(0);

    // Status badges
    expect(screen.getByText(/Cancellation Pending/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Cancelled/i).length).toBeGreaterThan(0);

    // Accordion buttons
    expect(screen.getAllByText(/PRICE BREAKDOWN/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/BOOKING DETAILS/i).length).toBeGreaterThan(0);
  });

  it('renders Hindi strings when Hindi dictionary is used', async () => {
    // Mock useTranslation to return Hindi strings from hi.json
    const reactI18next = await import('react-i18next');
    vi.spyOn(reactI18next, 'useTranslation').mockReturnValue({
      t: (key: string, defaultValueOrOptions?: any) => {
        const parts = key.split('.');
        let val: any = hiLocale;
        for (const part of parts) {
          if (val && typeof val === 'object') {
            val = val[part];
          } else {
            val = undefined;
            break;
          }
        }
        if (typeof val === 'string') {
          if (defaultValueOrOptions && typeof defaultValueOrOptions === 'object') {
            let str = val;
            for (const k of Object.keys(defaultValueOrOptions)) {
              str = str.replace(new RegExp(`{{\\s*${k}\\s*}}`, 'g'), String(defaultValueOrOptions[k]));
            }
            return str;
          }
          return val;
        }
        if (typeof defaultValueOrOptions === 'string') return defaultValueOrOptions;
        if (defaultValueOrOptions?.defaultValue) return defaultValueOrOptions.defaultValue;
        return key;
      },
      i18n: {
        changeLanguage: vi.fn(),
        language: 'hi',
      } as any,
    } as any);

    render(
      <MemoryRouter>
        <MyBookings />
      </MemoryRouter>
    );

    // Wait until cards are rendered
    expect(await screen.findByText('Aakash Parking')).toBeInTheDocument();

    // Overdue tab in Hindi
    expect(screen.getByRole('button', { name: /^विलंबित$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^सभी$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^आगामी$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^सक्रिय$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^पूर्ण$/i })).toBeInTheDocument();

    // Check-in & Check-out in Hindi
    expect(screen.getAllByText(/चेक-इन/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/चेक-आउट/).length).toBeGreaterThan(0);

    // Status badges in Hindi
    expect(screen.getByText(/रद्दीकरण लंबित/)).toBeInTheDocument();
    expect(screen.getAllByText(/रद्द/).length).toBeGreaterThan(0);

    // Accordion headers in Hindi
    expect(screen.getAllByText(/मूल्य विवरण/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/बुकिंग विवरण/).length).toBeGreaterThan(0);
  });
});
