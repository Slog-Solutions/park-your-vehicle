import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';

const mockUseAuth = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));
vi.mock('./GuestLoginPlaceholder', () => ({
  default: () => <div>guest-placeholder</div>,
}));

const renderWithRoute = (initialPath = '/protected', props = {}) =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/protected"
          element={
            <ProtectedRoute {...props}>
              <div>secret-content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>login-page</div>} />
        <Route path="/unauthorized" element={<div>unauthorized-page</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('ProtectedRoute', () => {
  it('shows a loading spinner while auth state is resolving', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false, loading: true, user: null });
    const { container } = renderWithRoute();
    expect(container.querySelector('.animate-spin')).toBeTruthy();
  });

  it('redirects to /login when not authenticated', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false, loading: false, user: null });
    renderWithRoute();
    expect(screen.getByText('login-page')).toBeInTheDocument();
  });

  it('shows the guest placeholder instead of redirecting when guestPlaceholder is set', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false, loading: false, user: null });
    renderWithRoute('/protected', { guestPlaceholder: true });
    expect(screen.getByText('guest-placeholder')).toBeInTheDocument();
  });

  it('renders children when authenticated', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: true, loading: false, user: { isAdmin: false } });
    renderWithRoute();
    expect(screen.getByText('secret-content')).toBeInTheDocument();
  });

  it('redirects a non-admin away from an admin-only route', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: true, loading: false, user: { isAdmin: false } });
    renderWithRoute('/protected', { requiresAdmin: true });
    expect(screen.getByText('unauthorized-page')).toBeInTheDocument();
  });

  it('allows an admin through an admin-only route', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: true, loading: false, user: { isAdmin: true } });
    renderWithRoute('/protected', { requiresAdmin: true });
    expect(screen.getByText('secret-content')).toBeInTheDocument();
  });
});
