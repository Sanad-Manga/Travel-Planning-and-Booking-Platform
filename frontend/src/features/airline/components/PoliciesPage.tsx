'use client';

import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { PageHeader } from '@/components/PageHeader';
import { useAuth } from '@/components/AuthProvider';
import { Skeleton } from '@/components/Skeleton';
import { useApi } from '@/api/useApi';
import { toFriendlyError } from '@/lib/apiError';
import { airlinePoliciesKey, type AirlinePolicies } from '../api';
import { BaggagePolicyForm } from './BaggagePolicyForm';
import { CancellationPolicyPanel } from './CancellationPolicyPanel';

/** FLT-08 / FLT-09: the airline moderator sets the baggage price and the cancellation refund tiers. */
export function PoliciesPage() {
  const { user } = useAuth();
  const airlineId = user?.airlineId;
  // The forms start from the stored values, so they are shown only once those have loaded.
  const policies = useApi<AirlinePolicies>(airlineId ? airlinePoliciesKey(airlineId) : null, { revalidateOnFocus: false });
  const failure = policies.error ? toFriendlyError(policies.error) : null;
  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/airline' }, { label: 'Policies' }]} />
      <PageHeader title="Airline policies" description="What passengers pay for extra bags and what they get back when they cancel." />
      {airlineId && !policies.data ? (
        failure ? (
          <Alert variant="error" hint={failure.hint} onRetry={() => void policies.mutate()}>
            {failure.message}
          </Alert>
        ) : (
          <div aria-busy="true" aria-label="Loading policies">
            <Skeleton />
          </div>
        )
      ) : airlineId && policies.data ? (
        <>
          <Card title="Extra baggage">
            <BaggagePolicyForm airlineId={airlineId} current={policies.data.baggagePolicy ?? undefined} />
          </Card>
          <Card title="Cancellation refunds">
            <CancellationPolicyPanel airlineId={airlineId} current={policies.data.cancellationTiers} />
          </Card>
        </>
      ) : (
        <Alert variant="warning">Your account is not linked to an airline yet, so there are no policies to set. Ask an admin to link it.</Alert>
      )}
    </>
  );
}
