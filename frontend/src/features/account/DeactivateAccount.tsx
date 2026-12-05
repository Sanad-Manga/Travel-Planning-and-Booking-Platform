'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/Alert';
import { useAuth } from '@/components/AuthProvider';
import { useConfirm } from '@/components/ConfirmProvider';
import { useToast } from '@/components/ToastProvider';
import { api } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';

/**
 * ACC-12: a traveller deactivates their own account after confirming. Only role USER sees it: the backend
 * answers 403 for admins and moderators (GitHub issue #225). Upcoming confirmed bookings block it with a
 * 409 whose message already says what to do, so that message is shown as is. On success the backend has
 * cleared the cookies; we go home, and forget the user locally only once /account has unmounted: doing it
 * here first would make RequireAuth send them to /login?returnTo=/account instead.
 */
export function DeactivateAccount() {
  const { user, resetSession } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const router = useRouter();
  const [failure, setFailure] = useState<FriendlyError | null>(null);
  const deactivated = useRef(false);

  useEffect(
    () => () => {
      if (deactivated.current) resetSession();
    },
    [resetSession],
  );

  if (user?.role !== 'USER') return null;

  async function onDeactivate() {
    setFailure(null);
    try {
      const done = await confirm({
        title: 'Deactivate your account?',
        message:
          'You will be signed out and cannot log in again. Your posts and public itineraries will be hidden, and your comments and reviews will show as "Deleted user".',
        confirmLabel: 'Deactivate account',
        destructive: true,
        onConfirm: async () => {
          await api('/users/me', { method: 'DELETE', body: { confirm: true }, redirectOn401: false });
        },
      });
      if (!done) return;
      deactivated.current = true;
      toast.success('Your account has been deactivated.');
      router.replace('/');
    } catch (error) {
      const friendly = toFriendlyError(error);
      setFailure(friendly.status === 409 ? { ...friendly, hint: 'Your account is still active.' } : friendly);
    }
  }

  return (
    <div className="deactivate-account">
      <p>
        Deactivating signs you out for good. You cannot do it while you have upcoming confirmed bookings.
      </p>
      {failure ? (
        <Alert variant="error" hint={failure.hint}>
          {failure.message}
        </Alert>
      ) : null}
      <div>
        <button type="button" className="btn btn-danger" onClick={() => void onDeactivate()}>
          Deactivate account
        </button>
      </div>
    </div>
  );
}
