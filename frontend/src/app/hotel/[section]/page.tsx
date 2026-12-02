import { notFound } from 'next/navigation';
import { HotelSectionPlaceholder } from '@/features/hotels/moderator/HotelSectionPlaceholder';

const sections = ['rooms', 'status', 'policies', 'reservations', 'reviews'];

export default async function HotelSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!sections.includes(section)) notFound();
  return <HotelSectionPlaceholder section={section} />;
}
