import type { Metadata } from 'next';
import { RoomsList } from '@/features/hotels/rooms/RoomsList';

export const metadata: Metadata = {
  title: 'Rooms | Hotel | Travel Planning and Booking Platform',
  robots: { index: false },
};

/** HTL-03: the moderator's rooms. The /hotel layout lets only hotel moderators in; this page takes priority over /hotel/[section]. */
export default function HotelRoomsPage() {
  return <RoomsList />;
}
