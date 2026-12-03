'use client';

import { useApi } from '@/api/useApi';
import type { Schema } from '@/api/types';
import { formatMoney } from '@/lib/formatMoney';
import { toFriendlyError } from '@/lib/apiError';
import { Alert } from './Alert';
import { Skeleton } from './Skeleton';
import { Spinner } from './Spinner';
import { StatusBadge } from './StatusBadge';

export interface RefundStatusProps {
  /** The refund id from a cancelled booking's details (PAY-03). */
  refundId: string;
}

type Refund = Schema<'RefundResponseDto'>;

/** The sentence under the badge: what the amount is doing, in plain words. */
function describe(refund: Refund, amount: string): string {
  if (refund.status === 'REFUNDED') return `${amount} has been refunded.`;
  if (refund.status === 'PENDING') return `${amount} is being refunded.`;
  return `The refund of ${amount} did not go through.`;
}

/**
 * PAY-03 / SCRUM-181: the amount and state of the refund for a cancelled booking. It reads
 * `GET /api/refunds/:id`. "Not found" (the refund is missing or belongs to someone else) is its own message and
 * has no retry, since asking again will not change it. Any other failure has a retry.
 */
export function RefundStatus({ refundId }: RefundStatusProps) {
  const { data, error, isLoading, mutate } = useApi<Refund>(`/api/refunds/${encodeURIComponent(refundId)}`);

  if (isLoading) {
    return (
      <div aria-busy="true">
        <Spinner label="Loading your refund" />
        <Skeleton lines={2} />
      </div>
    );
  }

  if (error?.statusCode === 404) {
    return (
      <Alert variant="warning" title="Refund not found">
        <p>We cannot find a refund with this reference.</p>
      </Alert>
    );
  }

  if (error || !data) {
    const friendly = toFriendlyError(error);
    return (
      <Alert variant="error" hint={friendly.hint} onRetry={() => void mutate()}>
        {friendly.message}
      </Alert>
    );
  }

  const amount = formatMoney(data.amountCents, data.currency);

  return (
    <section aria-label="Refund">
      <p>
        <StatusBadge status={data.status} />
      </p>
      <p>{describe(data, amount)}</p>
      {data.reason ? <p className="field-hint">Reason: {data.reason}</p> : null}
    </section>
  );
}
