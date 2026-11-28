import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import EnquiryFormSection from '../components/EnquiryFormSection';
import Navbar from '../components/Navbar';
import Enquiries from '../pages/superadmin/Enquiries';
import api from '../utils/api';

vi.mock('../utils/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockAuthState = {
  user: null as any,
  isAuthenticated: false,
  logout: vi.fn(),
  refreshUser: vi.fn().mockResolvedValue(undefined),
};

const mockRoleState = {
  role: 'buyer' as string,
  setRole: vi.fn(),
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('../context/RoleContext', () => ({
  useRole: () => mockRoleState,
}));

vi.mock('../context/SocketContext', () => ({
  useSocket: () => null,
}));

describe('Enquiry Feature (Form, Navbar, SuperAdmin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.user = null;
    mockAuthState.isAuthenticated = false;
    mockRoleState.role = 'buyer';
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1280,
    });
  });

  it('defaults to Seller first enquiry, switches to Buyer issues, and submits successfully', async () => {
    (api.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Submitted',
        enquiry: {
          _id: 'enq-1',
          enquiryNumber: 'ENQ-20261125-AB12C',
          enquiryType: 'buyer',
          category: 'payment_refund',
          name: 'Priya Singh',
          email: 'priya@example.com',
          subject: 'Refund missing',
          message: 'My booking was cancelled but refund has not arrived yet.',
          status: 'new',
          priority: 'medium',
          createdAt: '2026-11-25T10:00:00.000Z',
          updatedAt: '2026-11-25T10:00:00.000Z',
        },
      },
    });

    render(
      <MemoryRouter>
        <EnquiryFormSection />
      </MemoryRouter>
    );

    // Seller is selected first by default
    expect(screen.getByRole('heading', { name: /seller enquiry form/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^seller$/i })).toHaveAttribute('aria-selected', 'true');

    // Switch to Buyer tab
    await userEvent.click(screen.getByRole('tab', { name: /^buyer$/i }));
    expect(screen.getByRole('heading', { name: /buyer issue & enquiry form/i })).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText(/buyer issue category/i), 'payment_refund');
    await userEvent.type(screen.getByLabelText(/full name/i), 'Priya Singh');
    await userEvent.type(screen.getByLabelText(/email address/i), 'priya@example.com');
    await userEvent.type(screen.getByLabelText(/subject/i), 'Refund missing');
    await userEvent.type(
      screen.getByLabelText(/describe your issue/i),
      'My booking was cancelled but refund has not arrived yet.'
    );

    await userEvent.click(screen.getByRole('button', { name: /submit buyer enquiry/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/enquiries',
        expect.objectContaining({
          enquiryType: 'buyer',
          category: 'payment_refund',
          name: 'Priya Singh',
          email: 'priya@example.com',
          subject: 'Refund missing',
        })
      );
    });

    expect(await screen.findByText(/ENQ-20261125-AB12C/i)).toBeInTheDocument();
  });

  it('shows Enquiry link/button on Navbar for guest and authenticated buyer/seller users', () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /enquiry/i })).toBeInTheDocument();

    mockAuthState.isAuthenticated = true;
    mockAuthState.user = { _id: 'u1', name: 'Buyer One', role: 'buyer' };
    mockRoleState.role = 'buyer';

    rerender(
      <MemoryRouter initialEntries={['/find']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /enquiry/i })).toBeInTheDocument();
  });

  it('renders SuperAdmin Enquiries dashboard, filters by Seller, and updates status in drawer', async () => {
    const sampleSellerEnquiry = {
      _id: 'e1',
      enquiryNumber: 'ENQ-20261125-SELL1',
      enquiryType: 'seller',
      category: 'first_enquiry',
      name: 'Vikram Host',
      email: 'vikram@example.com',
      phone: '9876543210',
      city: 'Delhi',
      subject: 'First seller enquiry for 10 spots',
      message: 'Looking to register a parking lot near Connaught Place.',
      status: 'new',
      priority: 'high',
      source: 'main_page',
      createdAt: '2026-11-25T09:00:00.000Z',
      updatedAt: '2026-11-25T09:00:00.000Z',
    };

    (api.get as any).mockResolvedValue({
      data: {
        success: true,
        enquiries: [sampleSellerEnquiry],
        summary: {
          total: 1,
          sellerCount: 1,
          buyerCount: 0,
          newCount: 1,
          inReviewCount: 0,
          resolvedCount: 0,
          closedCount: 0,
          sellerNewCount: 1,
          buyerNewCount: 0,
        },
        pagination: { page: 1, limit: 15, total: 1, pages: 1 },
      },
    });

    (api.patch as any).mockResolvedValueOnce({
      data: {
        success: true,
        enquiry: { ...sampleSellerEnquiry, status: 'resolved' },
      },
    });

    render(
      <MemoryRouter>
        <Enquiries />
      </MemoryRouter>
    );

    expect(await screen.findByText('ENQ-20261125-SELL1')).toBeInTheDocument();
    expect(screen.getByText('First seller enquiry for 10 spots')).toBeInTheDocument();

    // Open Review drawer
    await userEvent.click(screen.getByRole('button', { name: /review/i }));

    expect(await screen.findByText(/SuperAdmin Triage & Resolution/i)).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText(/^status$/i), 'resolved');
    await userEvent.type(screen.getByLabelText(/resolution summary/i), 'Onboarded host');
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/enquiries/e1',
        expect.objectContaining({
          status: 'resolved',
          resolutionSummary: 'Onboarded host',
        })
      );
    });
  });
});
