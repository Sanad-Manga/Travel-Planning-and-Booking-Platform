'use client';

import { updateHotelPolicies, type HotelPolicies } from '@/api/hotels';
import { Alert } from '@/components/Alert';
import { useConfirm } from '@/components/ConfirmProvider';
import { TierEditor } from '@/components/TierEditor';
import { useToast } from '@/components/ToastProvider';
import type { CancellationTier } from '@/lib/cancellationTiers';

/**
 * HTL-10: the cancellation refund tiers of the hotel. Saving replaces the whole stored list; the times are saved by
 * their own form, so saving the tiers never touches them (and the other way round).
 */
export function HotelCancellationTiersForm({
  hotelId,
  tiers,
  onSaved,
}: {
  hotelId: string;
  tiers: HotelPolicies['cancellationTiers'];
  onSaved: (updated: HotelPolicies) => Promise<unknown>;
}) {
  const toast = useToast();
  const confirm = useConfirm();

  async function save(next: CancellationTier[]) {
    if (next.length === 0) {
      const ok = await confirm({
        title: 'Refund nothing on cancellation?',
        message: 'With no tiers, guests who cancel get no refund at all.',
        confirmLabel: 'Save with no refunds',
        destructive: true,
      });
      if (!ok) return;
    }
    const updated = await updateHotelPolicies(hotelId, { cancellationTiers: next });
    await onSaved(updated);
    toast.success('Cancellation tiers saved.');
  }

  return (
    <>
      <Alert variant="info">Saving replaces the whole current list of tiers, so enter every tier you want to keep.</Alert>
      <TierEditor tiers={tiers} event="check-in" onSave={save} saveLabel="Save tiers" />
    </>
  );
}
