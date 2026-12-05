import { beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshPublicPage } from './refreshPublicPage';

const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: (path: string) => revalidatePath(path) }));

describe('refreshPublicPage (ITN-20)', () => {
  beforeEach(() => revalidatePath.mockReset());

  it('drops the cached public page of that itinerary', async () => {
    await refreshPublicPage('674a1b2c3d4e5f6a7b8c9d0e');
    expect(revalidatePath).toHaveBeenCalledWith('/explore/674a1b2c3d4e5f6a7b8c9d0e');
  });

  // Anyone can call a server action with any text.
  it('ignores anything that is not an itinerary id', async () => {
    for (const id of ['', 'a1', '../blog', '674a1b2c3d4e5f6a7b8c9d0e/extra']) await refreshPublicPage(id);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
