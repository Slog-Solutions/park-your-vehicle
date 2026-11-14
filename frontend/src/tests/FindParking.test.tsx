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
  beforeEach(() => {
    vi.clearAllMocks();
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

    // Default vehicleType is 'car' -> fourWheeler slab price ₹50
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

    // Default is Car -> Car Only Plaza shown, Bike Only Stand hidden
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.queryByText('Bike Only Stand')).not.toBeInTheDocument();

    // Switch to Bike -> Bike Only Stand shown, Car Only Plaza hidden
    await userEvent.click(screen.getByRole('button', { name: /^bike$/i }));
    expect(screen.getByText('Bike Only Stand')).toBeInTheDocument();
    expect(screen.queryByText('Car Only Plaza')).not.toBeInTheDocument();

    // Switch back to Car -> Car Only Plaza shown, Bike Only Stand hidden
    await userEvent.click(screen.getByRole('button', { name: /^car$/i }));
    expect(screen.getByText('Car Only Plaza')).toBeInTheDocument();
    expect(screen.queryByText('Bike Only Stand')).not.toBeInTheDocument();
  });

  it('shows parking photo and verified logo only (no "Verified Space" text) in map popup', async () => {
    render(
      <MemoryRouter>
        <FindParking />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Aakash Parking').length).toBeGreaterThan(0);
    });

    expect(screen.queryByText(/verified space/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Verified')).toBeInTheDocument();
    const images = screen.getAllByAltText('Aakash Parking') as HTMLImageElement[];
    expect(images.some((img) => img.src.includes('aakash-parking.jpg'))).toBe(true);
  });
});
