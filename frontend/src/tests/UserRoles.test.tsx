import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Users from '../pages/superadmin/User';
import api from '../utils/api';

vi.mock('../utils/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('User Management Assigned Roles Badges & Moderation Drawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders individual assigned role badges correctly and never displays "BUYER / USER"', async () => {
    const mockUsers = [
      {
        _id: 'u1',
        name: 'Kunal Chauhan',
        email: 'official.kunal.1212@gmail.com',
        role: 'buyer',
        isActive: true,
        createdAt: '2026-11-12T00:00:00.000Z',
      },
      {
        _id: 'u2',
        name: 'Srijan Rawat',
        email: 'srijanseller@gmail.com',
        role: 'seller',
        isSeller: true,
        isActive: true,
        createdAt: '2026-11-05T00:00:00.000Z',
      },
      {
        _id: 'u3',
        name: 'Officer Vikram',
        email: 'vikram.police@example.com',
        isPolice: true,
        role: 'none',
        isActive: true,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
      {
        _id: 'u4',
        name: 'Captain Rohit',
        email: 'rohit.captain@example.com',
        isCaptain: true,
        role: 'none',
        isActive: true,
        createdAt: '2026-10-20T00:00:00.000Z',
      },
      {
        _id: 'u5',
        name: 'Operator Manoj',
        email: 'manoj.operator@example.com',
        role: 'operator',
        isActive: true,
        createdAt: '2026-10-15T00:00:00.000Z',
      },
      {
        _id: 'u6',
        name: 'General User',
        email: 'general.user@example.com',
        role: 'none',
        isActive: true,
        createdAt: '2026-10-10T00:00:00.000Z',
      },
    ];

    (api.get as any).mockResolvedValue({
      data: {
        users: mockUsers,
        total: 6,
        page: 1,
        pages: 1,
      },
    });

    render(
      <MemoryRouter>
        <Users />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('official.kunal.1212@gmail.com')).toBeInTheDocument();
    });

    // Check individual badges exist
    expect(screen.getByText('Buyer')).toBeInTheDocument();
    expect(screen.getByText('Seller')).toBeInTheDocument();
    expect(screen.getByText('Police')).toBeInTheDocument();
    expect(screen.getByText('Captain')).toBeInTheDocument();
    expect(screen.getByText('Operator')).toBeInTheDocument();
    expect(screen.getByText('User')).toBeInTheDocument();

    // Verify "Buyer / User" is NEVER rendered anywhere
    expect(screen.queryByText(/Buyer \/ User/i)).not.toBeInTheDocument();
  });

  it('renders rich Moderation & Status information including KYC, standing, and security signals', async () => {
    const mockUser = {
      _id: 'u101',
      name: 'Kunal Chauhan',
      email: 'official.kunal.1212@gmail.com',
      phone: '+919149043389',
      role: 'buyer',
      isActive: true,
      isVerified: true,
      phoneVerified: true,
      onlineStatus: true,
      termsAccepted: true,
      kycStatus: 'approved',
      kycMethod: 'drivingLicense',
      kycSubmittedAt: '2026-11-01T10:00:00.000Z',
      kycApprovedAt: '2026-11-02T10:00:00.000Z',
      kycData: {
        drivingLicense: {
          licenseNumber: 'DL-0420110012345',
          fullName: 'Kunal Chauhan',
          rto: 'Dehradun',
          bloodGroup: 'B+',
        },
      },
      userAddress: {
        fullAddress: 'Subhash Nagar, Sewla Khurd',
        city: 'Dehradun',
        pincode: '248002',
      },
      userAddressStatus: true,
      vehicles: [{ make: 'Honda', model: 'City', year: 2022, licensePlate: 'UK07AB1234' }],
      createdAt: '2026-11-12T00:00:00.000Z',
    };

    (api.get as any).mockResolvedValue({
      data: {
        users: [mockUser],
        total: 1,
        page: 1,
        pages: 1,
      },
    });

    render(
      <MemoryRouter>
        <Users />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('official.kunal.1212@gmail.com')).toBeInTheDocument();
    });

    // Click "Inspect" button to open drawer
    const inspectBtn = screen.getByRole('button', { name: /inspect/i });
    await userEvent.click(inspectBtn);

    // Switch to "Moderation & Status" tab
    const moderationTab = screen.getByRole('button', { name: /moderation & status/i });
    await userEvent.click(moderationTab);

    // Verify KYC Verification & Document Moderation section
    expect(screen.getByText(/KYC Verification & Document Moderation/i)).toBeInTheDocument();
    expect(screen.getByText(/Approved & Verified/i)).toBeInTheDocument();
    expect(screen.getByText(/DL-0420110012345/i)).toBeInTheDocument();

    // Verify Security & Verification Signals
    expect(screen.getByText(/Security & Verification Signals/i)).toBeInTheDocument();
    expect(screen.getByText(/Email Verification/i)).toBeInTheDocument();
    expect(screen.getByText(/Terms of Service/i)).toBeInTheDocument();

    // Verify Account Standing
    expect(screen.getByText(/Account is Active & in Good Standing/i)).toBeInTheDocument();
  });
});
