'use client';

import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { PageHeader } from '@/components/PageHeader';
import { useAuth } from '@/components/AuthProvider';
import { BaggagePolicyForm } from './BaggagePolicyForm';
import { CancellationPolicyPanel } from './CancellationPolicyPanel';

/** FLT-08 / FLT-09: the airline moderator sets the baggage price and the cancellation refund tiers. */
export function PoliciesPage() {
  const { user } = useAuth();
  const airlineId = user?.airlineId;
  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/airline' }, { label: 'Policies' }]} />
      <PageHeader title="Airline policies" description="What passengers pay for extra bags and what they get back when they cancel." />
      {airlineId ? (
        <>
          <Card title="Extra baggage">
            <BaggagePolicyForm airlineId={airlineId} />
          </Card>
          <Card title="Cancellation refunds">
            <CancellationPolicyPanel airlineId={airlineId} />
          </Card>
        </>
      ) : (
        <Alert variant="warning">Your account is not linked to an airline yet, so there are no policies to set. Ask an admin to link it.</Alert>
      )}
    </>
  );
}
