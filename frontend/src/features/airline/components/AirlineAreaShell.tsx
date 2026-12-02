'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import styles from '../airline.module.css';

const pages = [
  { href: '/airline', label: 'Overview' },
  { href: '/airline/flights', label: 'Flights' },
  { href: '/airline/flights/new', label: 'New flight' },
  { href: '/airline/policies', label: 'Policies' },
  { href: '/airline/profile', label: 'Profile' },
];

/** Side navigation of the airline area (a row that scrolls sideways at 375 px) around every airline page. */
export function AirlineAreaShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // The most specific link wins, so "/airline/flights/new" does not also light up "Flights".
  const current = [...pages].sort((a, b) => b.href.length - a.href.length).find(({ href }) => pathname === href || (href !== '/airline' && pathname.startsWith(`${href}/`)))?.href;
  return (
    <div className={styles.area}>
      <nav className={styles.navigation} aria-label="Airline management">
        <ul className={styles.navigationList}>
          {pages.map(({ href, label }) => (
            <li key={href}>
              <Link className={`${styles.navigationLink}${current === href ? ` ${styles.navigationLinkActive}` : ''}`} href={href} aria-current={current === href ? 'page' : undefined}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
