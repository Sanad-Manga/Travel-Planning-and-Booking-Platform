'use client';

import { useState } from 'react';
import { Alert } from '@/components/Alert';
import { useConfirm } from '@/components/ConfirmProvider';
import { TierEditor } from '@/components/TierEditor';
import { useToast } from '@/components/ToastProvider';
import { describeTier } from '@/lib/cancellationTiers';
import { setCancellationPolicy, type CancellationPolicy } from '../api';

/** FLT-09: the refund tiers: "cancel N or more days before departure, get P% back". Saving replaces the whole list. */
export function CancellationPolicyPanel({ airlineId, current }: { airlineId: string; current?: { daysBeforeThreshold: number; refundPercent: number }[] }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [saved, setSaved] = useState<CancellationPolicy | null>(null);

  async function save(tiers: { daysBeforeThreshold: number; refundPercent: number }[]) {
    if (tiers.length === 0) {
      const ok = await confirm({
        title: 'Refund nothing on cancellation?',
        message: 'With no tiers, passengers who cancel get no refund at all.',
        confirmLabel: 'Save with no refunds',
        destructive: true,
      });
      if (!ok) return;
    }
    setSaved(await setCancellationPolicy(airlineId, tiers));
    toast.success('Cancellation policy saved.');
  }

  return (
    <>
      <Alert variant="info">Saving replaces your whole current policy, so enter every tier you want to keep.</Alert>
      {saved ? (
        <Alert variant="success" title="Saved">
          {saved.cancellationTiers.length === 0 ? 'Passengers get no refund when they cancel.' : saved.cancellationTiers.map((tier) => describeTier(tier, 'departure')).join(' ')}
        </Alert>
      ) : null}
      <TierEditor tiers={saved?.cancellationTiers ?? current ?? []} event="departure" onSave={save} />
    </>
  );
}
