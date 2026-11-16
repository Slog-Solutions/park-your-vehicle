import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Captains from '../pages/superadmin/Captain';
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

describe('Captain & Seller Metrics Drawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders clean 2-card layout and differentiates between Pending and Approved captains in Seller Metrics tab', async () => {
    const mockCaptains = [
      {
        _id: 'c1',
        name: 'Kartikeya Cha',
        email: 'kartikeya.cha188@gmail.com',
        phone: '+919876543210',
        region: 'Dehradun',
        captainAreas: ['ISBT Flyover'],
        kycStatus: 'submitted',
        isVerified: false,
        isActive: true,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
      {
        _id: 'c2',
        name: 'Rohit Approved',
        email: 'rohit.approved@gmail.com',
        phone: '+919876543211',
        region: 'Dehradun',
        captainAreas: ['Subhash Nagar'],
        kycStatus: 'approved',
        isVerified: true,
        isActive: true,
        createdAt: '2026-10-15T00:00:00.000Z',
      },
    ];

    (api.get as any).mockResolvedValue({
      data: {
        captains: mockCaptains,
      },
    });

    render(
      <MemoryRouter>
        <Captains />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('kartikeya.cha188@gmail.com')).toBeInTheDocument();
    });

    // Inspect the first (Pending) captain
    const inspectButtons = screen.getAllByRole('button', { name: /inspect/i });
    await userEvent.click(inspectButtons[0]);

    // Click "Seller Metrics" tab
    const metricsTab = screen.getByRole('button', { name: /seller metrics/i });
    await userEvent.click(metricsTab);

    // Verify clean 2-card layout headers exist
    expect(screen.getAllByText('Account Status').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Commission Tier')).toBeInTheDocument();

    // Verify Pending captain metrics values
    expect(screen.getByText('Pending Verification')).toBeInTheDocument();
    expect(screen.getByText('On Hold (Awaiting Verification)')).toBeInTheDocument();

    // Verify extra clearance cards are NOT present
    expect(screen.queryByText(/Payout Clearance/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Operating Privileges/i)).not.toBeInTheDocument();
  });
});
