import type { ReactNode } from 'react';
import { HotelAreaNavigation } from './HotelAreaNavigation';
import styles from './hotelModerator.module.css';

export function HotelAreaShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.area}>
      <HotelAreaNavigation />
      <div className={styles.content}>{children}</div>
    </div>
  );
}
