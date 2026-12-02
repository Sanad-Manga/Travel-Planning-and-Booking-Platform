import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';

const sections: Record<string, { title: string; description: string }> = {
  rooms: { title: 'Rooms', description: 'Manage your hotel rooms and their prices.' },
  status: { title: 'Availability', description: 'Review and update room availability.' },
  policies: { title: 'Policies', description: 'Set check-in, check-out and cancellation policies.' },
  reservations: { title: 'Reservations', description: 'Review and manage guest reservations.' },
  reviews: { title: 'Reviews', description: 'Read guest reviews for your hotel.' },
};

export function HotelSectionPlaceholder({ section }: { section: string }) {
  const page = sections[section];
  if (!page) return null;

  return (
    <>
      <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: page.title }]} />
      <PageHeader title={page.title} description={page.description} />
      <EmptyState
        title={`${page.title} is coming soon`}
        description="This section will be available here when its management tools are ready."
        action={{ label: 'Back to hotel overview', href: '/hotel' }}
      />
    </>
  );
}
