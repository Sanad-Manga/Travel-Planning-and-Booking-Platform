import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

/** The example pages are developer references; a production build answers 404 for them. */
export default function ExamplesLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound();
  return children;
}
