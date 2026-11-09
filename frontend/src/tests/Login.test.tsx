// frontend/src/tests/Login.test.tsx
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Login from '../pages/Login';

// Mock dependencies
vi.mock('../components/SEO', () => ({
  default: () => <div data-testid="mock-seo" />,
}));

vi.mock('../firebase', () => ({
  auth: {},
}));

const mockLogin = vi.fn();
const mockGoogleLogin = vi.fn();
const mockUser = null;

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
    googleLogin: mockGoogleLogin,
    user: mockUser,
    isAuthenticated: false,
    loading: false,
    error: null,
  }),
}));

const renderLogin = () => {
  return render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>
  );
};

describe('Login Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders the login form with email and password fields', () => {
    const { container } = renderLogin();

    const emailInput = container.querySelector('#email');
    const passwordInput = container.querySelector('#password');
    const submitBtn = screen.getByRole('button', { name: /signInButton/i });

    expect(emailInput).toBeInTheDocument();
    expect(passwordInput).toBeInTheDocument();
    expect(submitBtn).toBeInTheDocument();
  });

  it('toggles password visibility when the eye button is clicked', async () => {
    const { container } = renderLogin();

    const passwordInput = container.querySelector('#password');
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleButton = screen.getByLabelText(/show password/i);
    await userEvent.click(toggleButton);

    expect(passwordInput).toHaveAttribute('type', 'text');

    const hideButton = screen.getByLabelText(/hide password/i);
    await userEvent.click(hideButton);

    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('does not call login if email is invalid', async () => {
    const { container } = renderLogin();

    const emailInput = container.querySelector('#email') as HTMLInputElement;
    const submitBtn = screen.getByRole('button', { name: /signInButton/i });

    await userEvent.type(emailInput, 'invalid-email');
    await userEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockLogin).not.toHaveBeenCalled();
    });
  });

  it('calls login function on submitting valid credentials', async () => {
    mockLogin.mockResolvedValueOnce({ role: 'buyer' });
    const { container } = renderLogin();

    const emailInput = container.querySelector('#email') as HTMLInputElement;
    const passwordInput = container.querySelector('#password') as HTMLInputElement;
    const submitBtn = screen.getByRole('button', { name: /signInButton/i });

    await userEvent.type(emailInput, 'valid@example.com');
    await userEvent.type(passwordInput, 'ValidPassword123');
    await userEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('valid@example.com', 'ValidPassword123');
    });
  });
});
