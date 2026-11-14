import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import PaymentDetail from '../pages/superadmin/PaymentDetail';
import api from '../utils/api';

vi.mock('../utils/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

// Recharts container mock to avoid jsdom layout zero-size issues
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 800, height: 400 }}>{children}</div>
    ),
  };
});

describe('PaymentDetail 360 Audit and Refund Drawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    const mockBooking = {
      _id: '64e000000000000000001234',
      totalPrice: 60,
      status: 'cancelled',
      paymentStatus: 'paid',
      createdAt: '2026-10-12T09:00:00.000Z',
      startTime: '2026-10-15T10:00:00.000Z',
      endTime: '2026-10-15T12:00:00.000Z',
      cancelledAt: '2026-10-13T09:11:51.000Z',
      user: {
        name: 'Aakash Manna',
        email: 'aakash@example.com',
        phone: '+919876543210',
      },
      parkingSpace: {
        title: 'Aakash Parking',
        address: 'ISBT Flyover',
        city: 'Dehradun',
      },
    };

    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/payment/admin/payments')) {
        return Promise.resolve({
          data: {
            payments: [],
            stats: { today: 0, week: 0, month: 0, total: 0 },
            summary: { totalPaid: 0, totalPending: 0, totalRefunded: 0, totalTransactions: 0 },
            revenueGraph: [],
            pagination: { totalPages: 1, totalRecords: 0 },
            allParkingSpaces: [],
            allUsers: [],
          },
        });
      }

      if (url.includes('/payment/admin/refunds-reconciler')) {
        return Promise.resolve({
          data: {
            summary: {
              totalInitiatedRefunds: 1,
              totalRefundedAmount: 50,
              pendingCount: 1,
              reconciledCount: 0,
            },
            refunds: [
              {
                bookingId: '64e000000000000000001234',
                paymentId: 'pay_test123',
                refundId: 'rfnd_test123',
                customerName: 'Aakash Manna',
                customerEmail: 'aakash@example.com',
                customerPhone: '+919876543210',
                refundAmount: 50,
                refundPercent: 85,
                retainedAmount: 10,
                refundStatus: 'pending',
                source: 'customer_portal',
                reasonCategory: 'CUSTOMER CANCELLATION',
                reasonMessage: 'Customer Cancelled Booking',
                initiatedAt: '2026-10-13T09:11:51.000Z',
                rawBooking: mockBooking,
              },
            ],
            refundPagination: {
              page: 1,
              limit: 10,
              totalRecords: 1,
              totalPages: 1,
            },
            reconciler: {
              latestRun: null,
              recentRuns: [],
              outcomeCounts: { all: 1, refunded: 0, rescued: 0, skipped: 0, failed: 0 },
              events: [],
              eventPagination: { page: 1, limit: 15, totalRecords: 0, totalPages: 1 },
            },
          },
        });
      }

      return Promise.resolve({ data: {} });
    });
  });

  it('opens drawer directly with Financial Summary (first tab) when clicking 360 Audit, and can switch to other tabs', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <PaymentDetail />
      </MemoryRouter>
    );

    // Switch to Refunds & Chargebacks tab
    const refundsSubTabBtn = await screen.findByRole('button', { name: /refunds & chargebacks/i });
    await user.click(refundsSubTabBtn);

    // Wait for the 360 Audit button to appear in the table
    const auditBtn = await screen.findByRole('button', { name: /360° Audit/i });
    expect(auditBtn).toBeInTheDocument();

    // Click 360 Audit button
    await user.click(auditBtn);

    // Verify the drawer is visible with transaction ID
    expect(await screen.findByText(/Transaction #00001234/i)).toBeInTheDocument();

    // Verify the Financial Summary (first tab) is active and rendered
    expect(screen.getByText('Financial Summary')).toBeInTheDocument();
    expect(screen.getByText(/Total Transaction Value/i)).toBeInTheDocument();
    expect(screen.getByText(/Base Parking Charge/i)).toBeInTheDocument();
    expect(screen.getByText(/Total Charged/i)).toBeInTheDocument();

    // Verify user can switch to Buyer, Parking & Refund Rules (second tab)
    const buyerTabBtn = screen.getByRole('button', { name: /Buyer, Parking & Refund Rules/i });
    await user.click(buyerTabBtn);

    expect(screen.getByText(/Cancellation & Booking Operations/i)).toBeInTheDocument();
    expect(screen.getByText(/Refund Slab Evaluation & Meter/i)).toBeInTheDocument();
  });
});
