import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightETicketDownload } from './FlightETicketDownload';

const apiFileMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ apiFile: (...args: unknown[]) => apiFileMock(...args) }));

let createObjectURLDescriptor: PropertyDescriptor | undefined;
let revokeObjectURLDescriptor: PropertyDescriptor | undefined;
let clickedFilename: string | undefined;

beforeEach(() => {
  apiFileMock.mockReset();
  clickedFilename = undefined;
  createObjectURLDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  revokeObjectURLDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:e-ticket') });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clickedFilename = this.download;
  });
});

afterEach(() => {
  if (createObjectURLDescriptor) Object.defineProperty(URL, 'createObjectURL', createObjectURLDescriptor);
  else Reflect.deleteProperty(URL, 'createObjectURL');
  if (revokeObjectURLDescriptor) Object.defineProperty(URL, 'revokeObjectURL', revokeObjectURLDescriptor);
  else Reflect.deleteProperty(URL, 'revokeObjectURL');
  vi.restoreAllMocks();
});

describe('FlightETicketDownload (FLT-23)', () => {
  it('downloads the PDF using the server attachment filename', async () => {
    const user = userEvent.setup();
    const blob = new Blob(['%PDF-ticket'], { type: 'application/pdf' });
    apiFileMock.mockResolvedValue({ blob, filename: 'e-ticket-FLT-123.pdf' });
    render(<FlightETicketDownload id="booking-1" bookingReference="FLT-123" />);

    await user.click(screen.getByRole('button', { name: 'Download e-ticket (PDF)' }));

    expect(apiFileMock).toHaveBeenCalledWith('/api/flight-bookings/booking-1/e-ticket');
    expect(clickedFilename).toBe('e-ticket-FLT-123.pdf');
  });

  it('shows a retryable message when the download request fails', async () => {
    const user = userEvent.setup();
    apiFileMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<FlightETicketDownload id="booking-1" bookingReference="FLT-123" />);

    await user.click(screen.getByRole('button', { name: 'Download e-ticket (PDF)' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t reach the server.');
    expect(screen.getByRole('button', { name: 'Retry download' })).toBeInTheDocument();
  });
});
