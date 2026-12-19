import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import PublicLanding from '../pages/PublicLanding';
import FindParking from '../components/search/FindParking';

const mockSpaces = vi.hoisted(() => [
  {
    _id: 'space-1',
    title: 'Aakash Parking',
    name: 'Aakash Parking',
    status: 'submitted',
    isOnline: true,
    location: { coordinates: [78.0322, 30.3165] as [number, number] },
    address: { street: 'ISBT Flyover, Dehradun', city: 'Dehradun' },
    availableSpots: 50,
    totalSpots: 50,
    vehicleSpots: { twoWheeler: 20, fourWheeler: 30, heavyWheeler: 0 },
  },
  {
    _id: 'space-2',
    title: 'New Web Parking',
    name: 'New Web Parking',
    status: 'submitted',
    isOnline: true,
    location: { coordinates: [77.5855, 12.9063] as [number, number] },
    address: { street: 'JP Nagar, Bengaluru', city: 'Bengaluru' },
    availableSpots: 60,
    totalSpots: 60,
    vehicleSpots: { twoWheeler: 0, fourWheeler: 60, heavyWheeler: 0 },
  },
]);

vi.mock('../components/AppShowcaseCarousel', () => ({
  default: () => <div data-testid="mock-app-showcase" />,
}));

vi.mock('../components/EnquiryFormSection', () => ({
  default: () => <div data-testid="mock-enquiry-section" />,
}));

vi.mock('../components/SEO', () => ({
  default: () => <div data-testid="mock-seo" />,
}));

vi.mock('../context/SocketContext', () => ({
  useSocket: () => null,
}));

vi.mock('../services/parking.service', () => ({
  parkingService: {
    getAllSpaces: vi.fn().mockResolvedValue(mockSpaces),
    getNearbySpaces: vi.fn().mockResolvedValue(mockSpaces),
  },
}));

vi.mock('react-map-gl', async () => {
  const React = await import('react');
  return {
    default: React.forwardRef(({ children }: any, _ref: any) => <div data-testid="mock-map">{children}</div>),
    Marker: ({ children }: any) => <div>{children}</div>,
    Popup: ({ children }: any) => <div>{children}</div>,
    NavigationControl: () => <div />,
  };
});

function SearchLocationSpy() {
  const location = useLocation();
  return <div data-testid="search-route-url">{`${location.pathname}${location.search}`}</div>;
}

function getHeroFindParkingButton() {
  const buttons = screen.getAllByRole('button', { name: /^find parking$/i });
  const submitBtn = buttons.find((btn) => btn.getAttribute('type') === 'submit');
  if (!submitBtn) throw new Error('Hero Find parking submit button not found');
  return submitBtn;
}

describe('PublicLanding Find parking search behavior', () => {
  const originalGeolocation = navigator.geolocation;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'geolocation', {
      value: originalGeolocation,
      configurable: true,
      writable: true,
    });
  });

  it('navigates to /search without Bengaluru or vehicleType=car when location is left empty', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<PublicLanding />} />
          <Route path="/search" element={<SearchLocationSpy />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.click(getHeroFindParkingButton());

    const routeUrl = screen.getByTestId('search-route-url').textContent || '';
    const parsedUrl = new URL(routeUrl, 'http://localhost');
    expect(parsedUrl.pathname).toBe('/search');
    expect(parsedUrl.searchParams.has('q')).toBe(false);
    expect(parsedUrl.searchParams.has('vehicleType')).toBe(false);
    expect(parsedUrl.searchParams.has('startTime')).toBe(true);
    expect(parsedUrl.searchParams.has('endTime')).toBe(true);
    expect(routeUrl).not.toContain('Bengaluru');
    expect(routeUrl).not.toContain('vehicleType=car');
  });

  it('navigates to /search without Bengaluru or vehicleType=car when clicking Find parking near me without selecting a city pill', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<PublicLanding />} />
          <Route path="/search" element={<SearchLocationSpy />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.click(screen.getByRole('button', { name: /^find parking near me$/i }));

    const routeUrl = screen.getByTestId('search-route-url').textContent || '';
    const parsedUrl = new URL(routeUrl, 'http://localhost');
    expect(parsedUrl.pathname).toBe('/search');
    expect(parsedUrl.searchParams.has('q')).toBe(false);
    expect(parsedUrl.searchParams.has('vehicleType')).toBe(false);
    expect(parsedUrl.searchParams.has('startTime')).toBe(true);
    expect(parsedUrl.searchParams.has('endTime')).toBe(true);
    expect(routeUrl).not.toContain('Bengaluru');
    expect(routeUrl).not.toContain('vehicleType=car');
  });

  it('navigates with the user-entered location without forcing vehicleType=car when no vehicle is clicked', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<PublicLanding />} />
          <Route path="/search" element={<SearchLocationSpy />} />
        </Routes>
      </MemoryRouter>
    );

    const locationInput = screen.getByPlaceholderText(/enter area, landmark or city/i);
    await userEvent.type(locationInput, 'Mumbai');
    await userEvent.click(getHeroFindParkingButton());

    expect(screen.getByTestId('search-route-url')).toHaveTextContent('/search?q=Mumbai');
    expect(screen.getByTestId('search-route-url').textContent).not.toContain('Bengaluru');
  });

  it('includes vehicleType when user explicitly selects Two-wheeler or Car before submitting', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<PublicLanding />} />
          <Route path="/search" element={<SearchLocationSpy />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.click(screen.getByRole('button', { name: /^two-wheeler$/i }));
    await userEvent.click(getHeroFindParkingButton());

    expect(screen.getByTestId('search-route-url')).toHaveTextContent('/search?vehicleType=bike');
  });

  it('asks for geolocation and shows all parking with All selected when user submits empty location and denies permission', async () => {
    const getCurrentPosition = vi.fn((_success: PositionCallback, error?: PositionErrorCallback) => {
      error?.({
        code: 1,
        message: 'User denied Geolocation',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      } as GeolocationPositionError);
    });

    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
      writable: true,
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<PublicLanding />} />
          <Route path="/search" element={<FindParking />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.click(getHeroFindParkingButton());

    await waitFor(() => {
      expect(getCurrentPosition).toHaveBeenCalledTimes(1);
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
      expect(screen.getAllByText('New Web Parking').length).toBeGreaterThan(0);
    });

    expect(screen.getByRole('button', { name: /^all$/i }).className).toContain('text-[#E01E42]');
    expect((screen.getByPlaceholderText(/search destination, area or city/i) as HTMLInputElement).value).toBe('');
  });

  it('renders Slog Solutions corporate information and copyright in the footer', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<PublicLanding />} />
        </Routes>
      </MemoryRouter>
    );

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText('A product of')).toBeInTheDocument();
    const companyLink = within(footer).getByRole('link', { name: 'Slog Solutions Pvt. Ltd.' });
    expect(companyLink).toHaveAttribute('href', 'https://www.slogsolutions.com/');
    expect(within(footer).getByText('Corporate Address')).toBeInTheDocument();
    expect(
      within(footer).getByText(
        '1st Floor, Institution of Engineers, Near ISBT, Dehradun (UK) – 248001'
      )
    ).toBeInTheDocument();
    const emailLink = within(footer).getByRole('link', { name: 'support@slogsolutions.com' });
    expect(emailLink).toHaveAttribute('href', 'mailto:support@slogsolutions.com');
    expect(
      within(footer).getByText('© 2026 SLOG SOLUTIONS PRIVATE LIMITED. All rights reserved.')
    ).toBeInTheDocument();
  });

  it('renders the Built by Slog Solutions section with company link and credentials', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<PublicLanding />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('THE TEAM BEHIND THE WHEEL')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /built and operated by\s*slog solutions\./i })
    ).toBeInTheDocument();
    expect(screen.getByAltText('Slog Solutions')).toBeInTheDocument();
    const meetLink = screen.getByRole('link', { name: 'Meet Slog Solutions' });
    expect(meetLink).toHaveAttribute('href', 'https://www.slogsolutions.com/');
    expect(screen.getByText('Smart transit')).toBeInTheDocument();
    expect(screen.getByText('AI vehicle recognition')).toBeInTheDocument();
    expect(screen.getByText('Security-first engineering')).toBeInTheDocument();
  });
});

