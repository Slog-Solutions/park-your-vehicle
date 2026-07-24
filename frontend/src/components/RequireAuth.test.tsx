import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RequireAuth from './RequireAuth';

const mockUseAuth = vi.fn();
const mockUseRole = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));
vi.mock('../context/RoleContext', () => ({
  useRole: () => mockUseRole(),
}));

const renderWithRoute = (role?: string) =>
  render(
    <MemoryRouter initialEntries={['/gated']}>
      <Routes>
        <Route
          path="/gated"
          element={
            <RequireAuth role={role as any}>
              <div>secret-content</div>
            </RequireAuth>
          }
        />
        <Route path="/login" element={<div>login-page</div>} />
        <Route path="/" element={<div>home-page</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('RequireAuth', () => {
  it('redirects to /login when there is no user', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false });
    mockUseRole.mockReturnValue({ role: null });
    renderWithRoute();
    expect(screen.getByText('login-page')).toBeInTheDocument();
  });

  it('renders children when logged in and no role is required', () => {
    mockUseAuth.mockReturnValue({ user: { _id: '1' }, loading: false });
    mockUseRole.mockReturnValue({ role: null });
    renderWithRoute();
    expect(screen.getByText('secret-content')).toBeInTheDocument();
  });

  it('redirects home when the user lacks the required role', () => {
    mockUseAuth.mockReturnValue({ user: { _id: '1', isCaptain: false }, loading: false });
    mockUseRole.mockReturnValue({ role: 'buyer' });
    renderWithRoute('captain');
    expect(screen.getByText('home-page')).toBeInTheDocument();
  });

  it('allows access via the isCaptain flag on the user object', () => {
    mockUseAuth.mockReturnValue({ user: { _id: '1', isCaptain: true }, loading: false });
    mockUseRole.mockReturnValue({ role: null });
    renderWithRoute('captain');
    expect(screen.getByText('secret-content')).toBeInTheDocument();
  });

  it('allows access via a matching RoleContext role', () => {
    mockUseAuth.mockReturnValue({ user: { _id: '1' }, loading: false });
    mockUseRole.mockReturnValue({ role: 'seller' });
    renderWithRoute('seller');
    expect(screen.getByText('secret-content')).toBeInTheDocument();
  });

  it('allows a super admin through a superadmin-gated route', () => {
    mockUseAuth.mockReturnValue({ user: { _id: '1', isSuperAdmin: true }, loading: false });
    mockUseRole.mockReturnValue({ role: null });
    renderWithRoute('superadmin');
    expect(screen.getByText('secret-content')).toBeInTheDocument();
  });
});
