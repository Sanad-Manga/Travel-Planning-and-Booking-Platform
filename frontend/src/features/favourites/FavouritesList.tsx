'use client';

import Link from 'next/link';
import { usePaginated } from '@/api/usePaginated';
import { DataTable, type TableColumn } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { emptyMessages } from '@/components/emptyMessages';
import { Pagination } from '@/components/Pagination';
import { formatInZone } from '@/lib/formatInZone';
import { FAVOURITES_PATH, type Favourite, type FavouriteType } from './api';
import { FavouriteButton } from './FavouriteButton';

const KINDS: Record<FavouriteType, { label: string; noun: string; path: string }> = {
  HOTEL: { label: 'Hotel', noun: 'hotel', path: '/hotels' },
  ITINERARY: { label: 'Itinerary', noun: 'itinerary', path: '/explore' },
};

/** The server sends no name for an item that is gone or no longer public. */
function nameOf(favourite: Favourite): string {
  return favourite.name ?? `Unavailable ${KINDS[favourite.type].noun}`;
}

/** The viewer's own zone: "saved on" is the day it happened for me. */
function viewerZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

const columns: TableColumn<Favourite>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (favourite) =>
      favourite.available ? (
        <Link href={`${KINDS[favourite.type].path}/${favourite.itemId}`}>{nameOf(favourite)}</Link>
      ) : (
        <div className="favourite-unavailable">
          <p>{nameOf(favourite)}</p>
          <p className="field-hint">No longer available. You can remove it from your list.</p>
        </div>
      ),
  },
  { id: 'type', header: 'Type', cell: (favourite) => KINDS[favourite.type].label },
  {
    id: 'saved',
    header: 'Saved',
    cell: (favourite) => <span className="nowrap">{formatInZone(favourite.addedAt, viewerZone(), { dateOnly: true })}</span>,
  },
  {
    id: 'favourite',
    header: 'Favourite',
    cell: (favourite) => <FavouriteButton type={favourite.type} itemId={favourite.itemId} itemName={nameOf(favourite)} />,
  },
];

/** BON-02: my saved hotels and public itineraries, newest first (the server's order), ten per page. */
export function FavouritesList() {
  const list = usePaginated<Favourite>(FAVOURITES_PATH);

  if (!list.error && list.data?.total === 0) {
    return (
      <EmptyState
        {...emptyMessages.favourites}
        // The shared wording mentions flights; only hotels and public itineraries can be saved.
        description="Hotels and public itineraries you save show up here."
        action={{ label: 'Explore public itineraries', href: '/explore' }}
      />
    );
  }

  return (
    <>
      <DataTable
        caption="Favourites"
        columns={columns}
        rows={list.items}
        rowKey={(favourite) => favourite.id}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => void list.revalidate()}
      />
      {list.data && !list.error && list.data.totalPages > 1 ? <Pagination {...list.data} onPageChange={list.setPage} /> : null}
    </>
  );
}
