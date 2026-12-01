import type { ReactNode } from 'react';
import type { ItineraryDay } from '../api';
import { formatCalendarDate } from '../format';

export const moveButtonId = (dayId: string, direction: 'up' | 'down') => `day-${dayId}-move-${direction}`;
export const editButtonId = (dayId: string) => `day-${dayId}-edit`;

interface DayCardProps {
  day: ItineraryDay;
  isFirst: boolean;
  isLast: boolean;
  /** A move is being saved: wait for it before moving again. */
  moving: boolean;
  onMove: (direction: 'up' | 'down') => void;
  onEdit: () => void;
  onDelete: () => void;
  /** The day's activities (ITN-10). */
  children?: ReactNode;
}

/** One day: its number, date and notes, with the move (ITN-08), edit (ITN-05) and delete (ITN-07) buttons. */
export function DayCard({ day, isFirst, isLast, moving, onMove, onEdit, onDelete, children }: DayCardProps) {
  const n = day.dayNumber;
  return (
    <article className="day-card">
      <h3 className="day-card-title">
        Day {n} · {formatCalendarDate(day.date)}
      </h3>
      {day.notes ? <p className="day-card-notes">{day.notes}</p> : <p className="field-hint">No notes yet.</p>}
      <div className="row-actions">
        <button type="button" id={moveButtonId(day.id, 'up')} className="btn btn-sm" aria-label={`Move day ${n} up`} disabled={isFirst || moving} onClick={() => onMove('up')}>
          Move up
        </button>
        <button type="button" id={moveButtonId(day.id, 'down')} className="btn btn-sm" aria-label={`Move day ${n} down`} disabled={isLast || moving} onClick={() => onMove('down')}>
          Move down
        </button>
        <button type="button" id={editButtonId(day.id)} className="btn btn-sm" aria-label={`Edit day ${n}`} onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="btn btn-sm btn-quiet-danger" aria-label={`Delete day ${n}`} onClick={onDelete}>
          Delete
        </button>
      </div>
      {children}
    </article>
  );
}
