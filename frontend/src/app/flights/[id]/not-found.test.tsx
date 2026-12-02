import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FlightNotFound from './not-found';

describe('/flights/[id] not found (FLT-17)', () => {
  it('says the flight is gone in plain words and offers the flight search', () => {
    render(<FlightNotFound />);

    expect(screen.getByRole('heading', { level: 1, name: 'Flight not found' })).toBeInTheDocument();
    expect(screen.getByText(/This flight may have been removed/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search flights' })).toHaveAttribute('href', '/flights');
  });
});
