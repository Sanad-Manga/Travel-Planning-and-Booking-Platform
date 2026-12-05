'use server';

import { revalidatePath } from 'next/cache';

/** An itinerary id is a MongoDB ObjectId. Anyone can call a server action, so nothing else is accepted. */
const ITINERARY_ID = /^[a-f0-9]{24}$/i;

/**
 * ITN-20: setting a trip private removes it at once, so its cached public page cannot wait for the next
 * revalidation. All this can do is make Next.js read the public data again on the next visit.
 */
export async function refreshPublicPage(id: string): Promise<void> {
  if (ITINERARY_ID.test(id)) revalidatePath(`/explore/${id}`);
}
