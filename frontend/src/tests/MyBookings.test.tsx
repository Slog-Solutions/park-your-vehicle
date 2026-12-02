import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import MyBookings from '../components/parking/MyBookings';
import { classifyCashfreeCheckoutResult, openCashfreeCheckout } from '../utils/cashfree';
import { fetchBookingChatUnreadSummary } from '../bookingchat/services/api';
import api from '../utils/api';
import hiLocale from '../locales/hi.json';

vi.mock('../utils/cashfree', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/cashfree')>();
  return {
    ...actual,
    openCashfreeCheckout: vi.fn(),
  };
});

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

describe('MyBookings Cashfree payment flow', () => {
  const futureStart = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const futureEnd = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();
  const unpaidBooking = {
    _id: 'b_cf_1',
    chargesApplied: true,
    parkingSpace: {
      _id: 'sp_cf_1',
      title: 'Kamya Parking',
      address: { street: 'MG Road', city: 'Bengaluru' },
    },
    status: 'accepted',
    paymentStatus: 'pending',
    totalPrice: 4.38,
    baseAmount: 4.38,
    startTime: futureStart,
    endTime: futureEnd,
  };

  let alertSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    localStorage.setItem('token', 'test-jwt-token');
    alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.mocked(fetchBookingChatUnreadSummary).mockResolvedValue({} as any);
    mockedAxios.get.mockResolvedValue({
      data: { bookings: [unpaidBooking] },
    } as any);
  });

  afterEach(() => {
    alertSpy?.mockRestore();
    localStorage.removeItem('token');
    sessionStorage.removeItem('pending_cf_payment');
  });

  it('initiates Cashfree directly, launches SDK modal with backend mode, and verifies payment', async () => {
    vi.mocked(openCashfreeCheckout).mockResolvedValue({
      paymentDetails: { paymentMessage: 'Payment finished in modal' },
    });
    mockedAxios.post.mockImplementation((async (url: string): Promise<any> => {
      if (url.includes('/api/payment/cashfree-initiate')) {
        return {
          data: {
            success: true,
            orderId: 'cf_order_test_1',
            paymentSessionId: 'session_cf_test_1',
            cashfreeMode: 'sandbox',
            amount: 438,
            currency: 'INR',
          },
        };
      }
      if (url.includes('/api/payment/cashfree-verify')) {
        return {
          data: {
            success: true,
            status: 'PAID',
            booking: { ...unpaidBooking, paymentStatus: 'paid', status: 'accepted' },
          },
        };
      }
      return { data: {} };
    }) as any);

    render(
      <MemoryRouter>
        <MyBookings />
      </MemoryRouter>
    );

    const payNowBtn = await screen.findByRole('button', { name: /Pay Now/i });
    fireEvent.click(payNowBtn);

    const cashfreeBtn = await screen.findByText(/Cashfree Payments/i);
    fireEvent.click(cashfreeBtn);

    await waitFor(() => {
      expect(mockedAxios.post).toHaveBeenCalledWith(
        expect.stringContaining('/api/payment/cashfree-initiate'),
        expect.objectContaining({
          bookingId: 'b_cf_1',
          amount: 438,
          isPaise: true,
          isFailover: false,
        }),
        expect.any(Object)
      );
    });

    await waitFor(() => {
      expect(openCashfreeCheckout).toHaveBeenCalledWith('session_cf_test_1', 'sandbox');
    });

    await waitFor(() => {
      expect(mockedAxios.post).toHaveBeenCalledWith(
        expect.stringContaining('/api/payment/cashfree-verify'),
        expect.objectContaining({
          bookingId: 'b_cf_1',
          orderId: 'cf_order_test_1',
        }),
        expect.any(Object)
      );
    });
  });

  it('skips verification cleanly when user aborts/closes Cashfree modal', async () => {
    vi.mocked(openCashfreeCheckout).mockResolvedValue({
      error: { message: 'Order session aborted by user' },
    });
    mockedAxios.post.mockImplementation((async (url: string): Promise<any> => {
      if (url.includes('/api/payment/cashfree-initiate')) {
        return {
          data: {
            success: true,
            orderId: 'cf_order_abort_1',
            paymentSessionId: 'session_cf_abort_1',
            cashfreeMode: 'sandbox',
          },
        };
      }
      return { data: {} };
    }) as any);

    render(
      <MemoryRouter>
        <MyBookings />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Pay Now/i }));
    fireEvent.click(await screen.findByText(/Cashfree Payments/i));

    await waitFor(() => {
      expect(openCashfreeCheckout).toHaveBeenCalledWith('session_cf_abort_1', 'sandbox');
    });

    const verifyCalls = mockedAxios.post.mock.calls.filter(([url]) =>
      String(url).includes('/api/payment/cashfree-verify')
    );
    expect(verifyCalls).toHaveLength(0);
    expect(window.alert).not.toHaveBeenCalled();
  });

  it('classifies Cashfree SDK checkout results accurately', () => {
    expect(classifyCashfreeCheckoutResult({ redirect: true })).toEqual({
      status: 'redirect',
      result: { redirect: true },
    });
    expect(classifyCashfreeCheckoutResult({ paymentDetails: { paymentMessage: 'Done' } })).toEqual({
      status: 'completed',
      result: { paymentDetails: { paymentMessage: 'Done' } },
    });
    expect(
      classifyCashfreeCheckoutResult({ error: { message: 'Payment was cancelled by user' } })
    ).toEqual({
      status: 'cancelled',
      message: 'Payment was cancelled by user',
    });
    expect(
      classifyCashfreeCheckoutResult({ error: { message: 'payment_session_id is invalid' } })
    ).toEqual({
      status: 'error',
      message: 'payment_session_id is invalid',
    });
  });

  it('recovers from transient fetch error via Retry button and avoids N+1 charge-fee on completed/paid bookings', async () => {
    localStorage.removeItem('token');
    mockedAxios.get
      .mockRejectedValueOnce({ response: { status: 429, data: { message: 'Too many requests' } } })
      .mockResolvedValueOnce({
        data: {
          bookings: [
            {
              _id: 'b_hist_1',
              chargesApplied: false,
              parkingSpace: { _id: 'sp_hist_1', title: 'Completed Lot', address: { city: 'Dehradun' } },
              status: 'completed',
              paymentStatus: 'paid',
              totalPrice: 120,
              startTime: '2026-11-10T10:00:00.000Z',
              endTime: '2026-11-10T12:00:00.000Z',
            },
          ],
        },
      } as any);

    render(
      <MemoryRouter>
        <MyBookings />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Failed to load/i)).toBeInTheDocument();
    expect(screen.getByText(/Failed to fetch bookings: Too many requests/i)).toBeInTheDocument();

    // Ensure missing token did NOT send literal "Bearer null"
    const firstCallConfig = mockedAxios.get.mock.calls[0]?.[1] as any;
    expect(firstCallConfig?.headers?.Authorization).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    expect(await screen.findByText('Completed Lot')).toBeInTheDocument();
    expect(screen.queryByText(/Failed to load/i)).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });
});
