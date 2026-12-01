'use client';

import { allKey, fetchAll, type AllItems, type City } from '@/api/referenceData';
import { useApi } from '@/api/useApi';

/** The city list (shared SWR cache with the city picker) as an id-to-name lookup that falls back to the id. */
export function useCityNames() {
  const { data } = useApi<AllItems<City>>(allKey('/api/cities'), { fetcher: fetchAll });
  const names = new Map((data?.items ?? []).map((city) => [city.cityId, city.name]));
  return (cityId: string) => names.get(cityId) ?? cityId;
}
