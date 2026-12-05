import type { Metadata } from 'next';
import { HotelModeratorReviewsClient } from '@/features/hotels/moderator/HotelModeratorReviewsClient';

export const metadata: Metadata = { title: 'Reviews | Travel Planning and Booking Platform' };

export default function HotelReviewsPage() {
  return <HotelModeratorReviewsClient />;
}
