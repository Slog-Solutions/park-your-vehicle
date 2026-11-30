import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Navbar from '../components/Navbar';
import AdminLayout from '../components/superadmin/common/AdminLayout';

const mockLogout = vi.fn();
const mockRefreshUser = vi.fn().mockResolvedValue(undefined);

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    logout: mockLogout,
    refreshUser: mockRefreshUser,
    user: {
      _id: 'superadmin-1',
      name: 'Super Admin',
      isAdmin: true,
      isSuperAdmin: true,
      role: 'none',
    },
  }),
}));

vi.mock('../context/RoleContext', () => ({
  useRole: () => ({
    role: 'none',
    setRole: vi.fn(),
  }),
}));

describe('Navbar Logout Visibility & Theme Toggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1024,
    });
  });

  it('renders Logout inside a shrink-0 action container and keeps nav links non-wrapping on desktop', () => {
    render(
      <MemoryRouter initialEntries={['/super-admin']}>
        <Navbar />
      </MemoryRouter>
    );

    const logoutButton = screen.getByRole('button', { name: /nav\.logout/i });
    expect(logoutButton).toBeInTheDocument();
    expect(logoutButton.className).toContain('shrink-0');
    expect(logoutButton.className).toContain('whitespace-nowrap');
    expect(logoutButton.parentElement?.className).toContain('shrink-0');

    const superAdminLink = screen.getByRole('link', { name: /nav\.superAdmin/i });
    expect(superAdminLink.className).toContain('whitespace-nowrap');
    expect(superAdminLink.parentElement?.className).toContain('min-w-0');
  });

  it('opens confirmation dialog and calls logout when confirmed', async () => {
    render(
      <MemoryRouter initialEntries={['/super-admin']}>
        <Navbar />
      </MemoryRouter>
    );

    await userEvent.click(screen.getByRole('button', { name: /nav\.logout/i }));
    const confirmButton = screen.getByRole('button', { name: /nav\.logoutConfirm/i });
    expect(confirmButton).toBeInTheDocument();

    await userEvent.click(confirmButton);
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('toggles dark and light mode from the upper navbar and persists preference', async () => {
    render(
      <MemoryRouter initialEntries={['/super-admin']}>
        <Navbar />
      </MemoryRouter>
    );

    const darkToggle = screen.getByRole('button', { name: /switch to dark mode/i });
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await userEvent.click(darkToggle);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('darkMode')).toBe('true');

    const lightToggle = screen.getByRole('button', { name: /switch to light mode/i });
    await userEvent.click(lightToggle);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('darkMode')).toBe('false');
  });

  it('does not render AdminTopbar inside AdminLayout', () => {
    render(
      <MemoryRouter initialEntries={['/super-admin']}>
        <AdminLayout activeTab="paymendetail" setActiveTab={vi.fn()}>
          <div>Dashboard Content</div>
        </AdminLayout>
      </MemoryRouter>
    );

    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
    expect(screen.queryByText(/search records/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^production$/i)).not.toBeInTheDocument();
  });
});
