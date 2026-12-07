import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import FindParking from '../components/search/FindParking';

const mockSpaces = vi.hoisted(() => [
  {
    _id: 'space-1',
    title: 'Aakash Parking',
    name: 'Aakash Parking',
    status: 'submitted',
    isOnline: true,
    rating: 4.8,
    photos: ['https://example.com/aakash-parking.jpg'],
    location: { coordinates: [78.0322, 30.3165] as [number, number] },
    address: { street: 'ISBT Flyover, Dehradun, 248171, India', city: 'Dehradun' },
    availableSpots: 170,
    totalSpots: 170,
    vehicleSpots: { twoWheeler: 60, fourWheeler: 90, heavyWheeler: 20 },
    availableVehicleSpots: { twoWheeler: 55, fourWheeler: 85, heavyWheeler: 20 },
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 20, type: 'fixed' }] },
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 50, type: 'fixed' }] },
        heavyWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 80, type: 'fixed' }] },
      },
      day: { twoWheeler: 100, fourWheeler: 250, heavyWheeler: 400 },
    },
  },
  {
    _id: 'space-2',
    title: 'Car Only Plaza',
    name: 'Car Only Plaza',
    status: 'submitted',
    isOnline: true,
    location: { coordinates: [78.0422, 30.3265] as [number, number] },
    address: { street: 'Rajpur Road, Dehradun', city: 'Dehradun' },
    availableSpots: 40,
    totalSpots: 40,
    vehicleSpots: { twoWheeler: 0, fourWheeler: 40, heavyWheeler: 0 },
    pricing: {
      hourly: {
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 60, type: 'fixed' }] },
      },
    },
  },
  {
    _id: 'space-3',
    title: 'Bike Only Stand',
    name: 'Bike Only Stand',
    status: 'submitted',
    isOnline: true,
    location: { coordinates: [78.0522, 30.3365] as [number, number] },
    address: { street: 'Clock Tower, Dehradun', city: 'Dehradun' },
    availableSpots: 30,
    totalSpots: 30,
    vehicleSpots: { twoWheeler: 30, fourWheeler: 0, heavyWheeler: 0 },
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 15, type: 'fixed' }] },
      },
    },
  },
  {
    _id: 'space-4',
    title: 'New Web Parking',
    name: 'New Web Parking',
    status: 'submitted',
    isOnline: true,
    location: { coordinates: [77.5855, 12.9063] as [number, number] },
    address: { street: 'JP Nagar, Bangalore', city: 'Bangalore' },
    availableSpots: 100,
    totalSpots: 100,
    vehicleSpots: { twoWheeler: 20, fourWheeler: 60, heavyWheeler: 20 },
    pricing: {
      hourly: {
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 40, type: 'fixed' }] },
      },
    },
  },
  {
    _id: 'space-5',
    title: 'Car Available Bike Full',
    name: 'Car Available Bike Full',
    status: 'submitted',
    isOnline: true,
    location: { coordinates: [78.0622, 30.3465] as [number, number] },
    address: { street: 'Paltan Bazaar, Dehradun', city: 'Dehradun' },
    availableSpots: 10,
    totalSpots: 30,
    vehicleSpots: { twoWheeler: 20, fourWheeler: 10, heavyWheeler: 0 },
    availableVehicleSpots: { twoWheeler: 0, fourWheeler: 10, heavyWheeler: 0 },
    pricing: {
      hourly: {
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 50, type: 'fixed' }] },
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 20, type: 'fixed' }] },
      },
    },
  },
]);

vi.mock('../components/SEO', () => ({
  default: () => <div data-testid="mock-seo" />,
}));

vi.mock('../context/SocketContext', () => ({
  useSocket: () => null,
}));

vi.mock('../utils/geocoding', () => ({
  searchLocation: vi.fn().mockResolvedValue([
    {
      placeName: 'Dehradun, Uttarakhand, India',
      latitude: 30.3165,
      longitude: 78.0322,
    },
  ]),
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

describe('FindParking Pricing & Total Spots Breakdown', () => {
  const originalGeolocation = navigator.geolocation;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, 'geolocation', {
      value: originalGeolocation,
      configurable: true,
      writable: true,
    });
  });

  it('displays actual database pricing instead of Free and switches between Car and Bike pricing', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    // Default vehicleType is 'all' -> shows starting hourly rate ₹50 and All button is active
    expect(screen.getByRole('button', { name: /^all$/i }).className).toContain('text-[#E01E42]');
    expect(screen.getAllByText('₹50').length).toBeGreaterThan(0);
    expect(screen.queryByText('Free')).not.toBeInTheDocument();

    // Switch to Bike -> twoWheeler slab price ₹20
    await userEvent.click(screen.getByRole('button', { name: /^bike$/i }));
    expect(screen.getAllByText('₹20').length).toBeGreaterThan(0);
  });

  it('shows Bike, Car, and Other vehicle spots breakdown when clicking total spots', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    const totalSpotsBtn = screen.getByRole('button', { name: /170 total spots/i });
    expect(screen.queryByText('60 spots')).not.toBeInTheDocument();

    await userEvent.click(totalSpotsBtn);

    expect(screen.getByText('60 spots')).toBeInTheDocument();
    expect(screen.getByText('90 spots')).toBeInTheDocument();
    expect(screen.getByText('20 spots')).toBeInTheDocument();
  });

  it('fills search bar directly when clicking a suggestion and supports the Search button beside Near me', async () => {
    const { parkingService } = await import('../services/parking.service');
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    const searchBox = screen.getByPlaceholderText(/search destination, area or city/i) as HTMLInputElement;
    await userEvent.click(searchBox);

    const suggestionList = screen.getByRole('listbox', { name: /search suggestions/i });
    expect(suggestionList).toBeInTheDocument();

    const suggestionBtn = screen.getByRole('button', { name: /dehradun popular city/i });
    await userEvent.click(suggestionBtn);

    expect(searchBox.value).toBe('Dehradun');

    const searchBtn = screen.getByRole('button', { name: /^search$/i });
    expect(searchBtn).toBeInTheDocument();

    await userEvent.clear(searchBox);
    await userEvent.type(searchBox, 'Dehradun');
    await userEvent.click(searchBtn);

    await waitFor(() => {
      expect(parkingService.getNearbySpaces).toHaveBeenCalledWith(30.3165, 78.0322);
    });
  });

  it('filters displayed parking spaces to Car-only or Bike-only when toggling Car and Bike', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    // Default is All -> Car Only Plaza, Car Available Bike Full, and Bike Only Stand all shown
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.getByText('Car Available Bike Full')).toBeInTheDocument();
    expect(screen.getByText('Bike Only Stand')).toBeInTheDocument();
    expect(screen.getByText('170 spots free')).toBeInTheDocument();

    // Switch to Car -> Car Only Plaza & Car Available Bike Full shown, Bike Only Stand hidden
    await userEvent.click(screen.getByRole('button', { name: /^car$/i }));
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.getByText('Car Available Bike Full')).toBeInTheDocument();
    expect(screen.queryByText('Bike Only Stand')).not.toBeInTheDocument();
    expect(screen.getByText('85 spots free')).toBeInTheDocument();

    // Switch to Bike -> Bike Only Stand shown, Car Only Plaza & Car Available Bike Full hidden (since bike avail = 0)
    await userEvent.click(screen.getByRole('button', { name: /^bike$/i }));
    expect(screen.getByText('Bike Only Stand')).toBeInTheDocument();
    expect(screen.queryByText('Car Only Plaza')).not.toBeInTheDocument();
    expect(screen.queryByText('Car Available Bike Full')).not.toBeInTheDocument();
    expect(screen.getByText('55 spots free')).toBeInTheDocument();

    // Switch back to Car -> Car Only Plaza shown, Bike Only Stand hidden
    await userEvent.click(screen.getByRole('button', { name: /^car$/i }));
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.getByText('Car Available Bike Full')).toBeInTheDocument();
    expect(screen.queryByText('Bike Only Stand')).not.toBeInTheDocument();
    expect(screen.getByText('85 spots free')).toBeInTheDocument();
  });

  it('shows map popup content from reference picture 1 with (Private Space) line removed', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    // Verified badge icon and rating are present
    expect(screen.getByLabelText('Verified')).toBeInTheDocument();
    expect(screen.getByText('4.8')).toBeInTheDocument();
    expect(screen.getByText(/24 reviews/i)).toBeInTheDocument();

    // The line "Private Space • spots free" is removed from the map popup
    expect(screen.queryByText(/Private Space •/i)).not.toBeInTheDocument();

    // RATE and Book button are present
    expect(screen.getByText('RATE')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /book/i }).length).toBeGreaterThan(0);

    const images = screen.getAllByAltText('Aakash Parking') as HTMLImageElement[];
    expect(images.some((img) => img.src.includes('aakash-parking.jpg'))).toBe(true);

    const nextBtn = screen.getByLabelText('Next image');
    expect(nextBtn).toBeInTheDocument();
    await userEvent.click(nextBtn);
  });

  it('shows Bengaluru parking spaces and excludes Dehradun parking spaces when searching Bengaluru', async () => {
    const { searchLocation } = await import('../utils/geocoding');
    (searchLocation as any).mockResolvedValueOnce([
      {
        placeName: 'Bengaluru, Karnataka, India',
        latitude: 12.9716,
        longitude: 77.5946,
      },
    ]);

    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    const searchBox = screen.getByPlaceholderText(/search destination, area or city/i) as HTMLInputElement;
    const searchBtn = screen.getByRole('button', { name: /^search$/i });

    await userEvent.clear(searchBox);
    await userEvent.type(searchBox, 'Bengaluru');
    await userEvent.click(searchBtn);

    await waitFor(() => {
      // Should show the Bengaluru parking space
      expect(screen.getAllByText('New Web Parking').length).toBeGreaterThan(0);
      // Should NOT show Dehradun spaces
      expect(screen.queryByText('Aakash Parking')).not.toBeInTheDocument();
      expect(screen.queryByText('Car Only Plaza')).not.toBeInTheDocument();
    });
  });

  it('displays the clicked parking spot at the very top of the side parking options list', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    const carPlazaCards = screen.getAllByText('Car Only Plaza');
    await userEvent.click(carPlazaCards[0]);

    await waitFor(() => {
      const cardTitles = screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent);
      expect(cardTitles[0]).toBe('Car Only Plaza');
    });
  });

  it('opens a dropdown of important information when clicking the parking space picture and allows closing it', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    // Initially, the Important Information dropdown is not open
    expect(screen.queryByText('Important Information')).not.toBeInTheDocument();

    // Click the thumbnail picture button for Aakash Parking
    const thumbBtn = screen.getByRole('button', { name: /view important details for aakash parking/i });
    await userEvent.click(thumbBtn);

    // Now Important Information dropdown is open
    expect(screen.getByText('Important Information')).toBeInTheDocument();
    expect(screen.getByText('Operating Hours')).toBeInTheDocument();
    expect(screen.getByText('24/7 Access')).toBeInTheDocument();

    // Click the Close button inside the dropdown
    const closeBtn = screen.getByRole('button', { name: /close information/i });
    await userEvent.click(closeBtn);

    // Dropdown is closed
    expect(screen.queryByText('Important Information')).not.toBeInTheDocument();
  });

  it('allows closing and opening the sidebar parking list', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    // Close button should be present in the sidebar header
    const closeListBtn = screen.getByRole('button', { name: /close list/i });
    expect(closeListBtn).toBeInTheDocument();

    // Click Close to collapse the sidebar list
    await userEvent.click(closeListBtn);

    // Open List button appears
    const openListBtn = screen.getByRole('button', { name: /open list/i });
    expect(openListBtn).toBeInTheDocument();

    // Click Open List to expand the sidebar list again
    await userEvent.click(openListBtn);

    // Sidebar list is back and Close button is visible again
    expect(screen.getByRole('button', { name: /close list/i })).toBeInTheDocument();
  });

  it('opens important information dropdown below when clicking on a parking card and closes it via Close button', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    const titleEl = screen.getAllByText('Aakash Parking')[0];
    await userEvent.click(titleEl);

    expect(screen.getByText(/important information/i)).toBeInTheDocument();
    expect(screen.getByText('Operating Hours')).toBeInTheDocument();
    expect(screen.getByText('24/7 Access')).toBeInTheDocument();
    expect(screen.getByText('Safety & Security')).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /close information/i });
    await userEvent.click(closeBtn);

    expect(screen.queryByText(/important information/i)).not.toBeInTheDocument();
  });

  it('immediately updates pricing and availability everywhere across list, markers, and popup when switching between Car and Bike', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    // 1. ALL MODE (default):
    expect(screen.getByText('170 spots free')).toBeInTheDocument();
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.getByText('Bike Only Stand')).toBeInTheDocument();

    // 2. SWITCH TO CAR:
    const carBtn = screen.getByRole('button', { name: /^car$/i });
    await userEvent.click(carBtn);

    // Car available spots: 85 free spots
    expect(screen.getByText('85 spots free')).toBeInTheDocument();
    // Car hourly rate: ₹50 / hour
    expect(screen.getByText('₹50 / hour')).toBeInTheDocument();
    // Popup RATE shows ₹50 / hour
    const rateEl = screen.getByText('RATE').nextElementSibling;
    expect(rateEl?.textContent).toContain('₹50 / hour');

    // Car-only plaza is visible, Bike-only stand is filtered out
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.queryByText('Bike Only Stand')).not.toBeInTheDocument();

    // 3. SWITCH TO BIKE:
    const bikeBtn = screen.getByRole('button', { name: /^bike$/i });
    await userEvent.click(bikeBtn);

    // Bike available spots: 55 free spots immediately
    expect(screen.getByText('55 spots free')).toBeInTheDocument();
    // Bike hourly rate: ₹20 / hour immediately
    expect(screen.getByText('₹20 / hour')).toBeInTheDocument();
    // Popup RATE immediately updates to ₹20 / hour
    expect(rateEl?.textContent).toContain('₹20 / hour');

    // Bike-only stand is now visible, Car-only plaza is filtered out
    expect(screen.getByText('Bike Only Stand')).toBeInTheDocument();
    expect(screen.queryByText('Car Only Plaza')).not.toBeInTheDocument();

    // 4. SWITCH BACK TO CAR:
    await userEvent.click(carBtn);

    // Instantly back to car data
    expect(screen.getByText('85 spots free')).toBeInTheDocument();
    expect(screen.getByText('₹50 / hour')).toBeInTheDocument();
    expect(rateEl?.textContent).toContain('₹50 / hour');
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.queryByText('Bike Only Stand')).not.toBeInTheDocument();
  });

  it('supports selecting All, Car, Bike, or Heavy vehicle with vehicle-specific pricing, spots, and filtering', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    // 1. ALL option:
    const allBtn = screen.getByRole('button', { name: /^all$/i });
    await userEvent.click(allBtn);

    // Shows all parkings (Car-only plaza, Bike-only stand, and Aakash parking)
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.getByText('Bike Only Stand')).toBeInTheDocument();
    expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);

    // 2. HEAVY option:
    const heavyBtn = screen.getByRole('button', { name: /^heavy$/i });
    await userEvent.click(heavyBtn);

    // Aakash Parking has 20 heavy spots and ₹80 slab pricing
    expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    expect(screen.getByText('20 spots free')).toBeInTheDocument();
    expect(screen.getByText('₹80 / hour')).toBeInTheDocument();
    // Car Only Plaza and Bike Only Stand have 0 heavy spots -> filtered out
    expect(screen.queryByText('Car Only Plaza')).not.toBeInTheDocument();
    expect(screen.queryByText('Bike Only Stand')).not.toBeInTheDocument();

    // 3. BIKE option:
    const bikeBtn = screen.getByRole('button', { name: /^bike$/i });
    await userEvent.click(bikeBtn);
    expect(screen.getByText('Bike Only Stand')).toBeInTheDocument();
    expect(screen.getByText('55 spots free')).toBeInTheDocument();
    expect(screen.getByText('₹20 / hour')).toBeInTheDocument();
    expect(screen.queryByText('Car Only Plaza')).not.toBeInTheDocument();

    // 4. CAR option:
    const carBtn = screen.getByRole('button', { name: /^car$/i });
    await userEvent.click(carBtn);
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.getByText('85 spots free')).toBeInTheDocument();
    expect(screen.getByText('₹50 / hour')).toBeInTheDocument();
    expect(screen.queryByText('Bike Only Stand')).not.toBeInTheDocument();
  });

  it('automatically requests geolocation when no location is provided and loads nearby spaces when allowed', async () => {
    const { parkingService } = await import('../services/parking.service');
    const getCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: 28.6139,
          longitude: 77.209,
        } as GeolocationCoordinates,
        timestamp: Date.now(),
      } as GeolocationPosition);
    });

    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
      writable: true,
    });

    render(
      <MemoryRouter initialEntries={['/find']}>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(getCurrentPosition).toHaveBeenCalledTimes(1);
      expect(parkingService.getNearbySpaces).toHaveBeenCalledWith(28.6139, 77.209);
    });

    expect(screen.getByText('Showing parking near your current location')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^all$/i }).className).toContain('text-[#E01E42]');
  });

  it('falls back to showing all parking spaces when geolocation permission is denied', async () => {
    const { parkingService } = await import('../services/parking.service');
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
      <MemoryRouter initialEntries={['/find']}>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(getCurrentPosition).toHaveBeenCalledTimes(1);
      expect(parkingService.getAllSpaces).toHaveBeenCalledTimes(1);
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.getByText('Bike Only Stand')).toBeInTheDocument();
    expect(screen.getByText('New Web Parking')).toBeInTheDocument();
    expect(screen.getByText('Could not access device location. Showing all spaces.')).toBeInTheDocument();
  });

  it('does not trigger automatic geolocation prompt when a location query is provided in the URL', async () => {
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition },
      configurable: true,
      writable: true,
    });

    render(
      <MemoryRouter initialEntries={['/search?q=Dehradun']}>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    expect(getCurrentPosition).not.toHaveBeenCalled();
  });
});
