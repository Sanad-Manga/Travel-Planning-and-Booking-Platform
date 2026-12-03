import type { Metadata } from 'next';
import { RoomDetail } from '@/features/hotels/rooms/RoomDetail';

export const metadata: Metadata = {
  title: 'Room | Hotel | Travel Planning and Booking Platform',
  robots: { index: false },
};

/** HTL-03..06: one room: details, availability, blocked dates, sale status and deletion. */
export default async function HotelRoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <RoomDetail roomId={roomId} />;
}
