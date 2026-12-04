'use client';

import { useState } from 'react';
import { flightBookingETicketPath } from '@/api/flightBookings';
import { Alert } from '@/components/Alert';
import { Spinner } from '@/components/Spinner';
import { apiFile } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import styles from './flight-bookings.module.css';

export function FlightETicketDownload({ id, bookingReference }: { id: string; bookingReference: string }) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<FriendlyError | null>(null);

  async function downloadETicket() {
    setError(null);
    setIsDownloading(true);
    try {
      const { blob, filename } = await apiFile(flightBookingETicketPath(id));
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename ?? `e-ticket-${bookingReference}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    } catch (failure) {
      setError(toFriendlyError(failure));
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div className={styles.eticketDownload}>
      <button
        type="button"
        className={`btn btn-primary ${styles.eticketAction}`}
        onClick={() => void downloadETicket()}
        disabled={isDownloading}
        aria-busy={isDownloading}
      >
        {isDownloading ? (
          <>
            <Spinner size="sm" label="Downloading e-ticket" /> Preparing e-ticket…
          </>
        ) : 'Download e-ticket (PDF)'}
      </button>
      {error ? (
        <Alert
          variant="error"
          title="We couldn’t download your e-ticket"
          hint={error.hint}
          onRetry={error.retryable && !isDownloading ? () => void downloadETicket() : undefined}
          retryLabel="Retry download"
        >
          {error.message}
        </Alert>
      ) : null}
    </div>
  );
}
