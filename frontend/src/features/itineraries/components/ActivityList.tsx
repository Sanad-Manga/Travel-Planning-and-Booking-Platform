'use client';

import Image from 'next/image';
import { useState } from 'react';
import { removeImage, uploadImage } from '@/api/uploads';
import { useConfirm } from '@/components/ConfirmProvider';
import { ImageUploader, type ImageReference } from '@/components/ImageUploader';
import { useToast } from '@/components/ToastProvider';
import { ApiError } from '@/lib/api';
import { toFriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import {
  activityDeletionMessage,
  centsToInput,
  EMPTY_ACTIVITY,
  toCreateBody,
  toUpdateBody,
  type ActivityFormValues,
} from '../activityForm';
import { addActivity, deleteActivity, updateActivity, type Activity, type ItineraryDay } from '../api';
import { ActivityForm } from './ActivityForm';

export const addActivityButtonId = (dayId: string) => `day-${dayId}-add-activity`;
export const editActivityButtonId = (activityId: string) => `activity-${activityId}-edit`;

const valuesOf = (activity: Activity): ActivityFormValues => ({
  name: activity.name,
  description: activity.description,
  time: activity.time ?? '',
  cost: centsToInput(activity.costCents),
});

/** ITN-12: the photos of a saved activity, through the shared uploader (GEN-08). */
function ActivityPhotos({ activity, onChanged }: { activity: Activity; onChanged: () => unknown }) {
  const [images, setImages] = useState<readonly ImageReference[]>(activity.images);
  return (
    <ImageUploader
      label={`Photos of ${activity.name}`}
      images={images}
      onChange={(update) => {
        setImages(update);
        void onChanged();
      }}
      upload={(file) => uploadImage({ kind: 'activity', id: activity.id }, file)}
      remove={(image) => removeImage({ kind: 'activity', id: activity.id, imageId: image.id })}
    />
  );
}

function ActivityDetails({ activity }: { activity: Activity }) {
  return (
    <>
      {activity.description ? <p className="day-card-notes">{activity.description}</p> : null}
      {activity.costCents !== null ? <p className="activity-cost">Cost: {formatMoney(activity.costCents, activity.currency)}</p> : null}
      {activity.images.length > 0 ? (
        <ul className="activity-photos">
          {activity.images.map((image, index) => (
            <li key={image.id}>
              <Image src={image.url} alt={`${activity.name}, photo ${index + 1}`} width={128} height={96} unoptimized />
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

interface ActivityListProps {
  itineraryId: string;
  day: ItineraryDay;
  currency?: string;
  /** The form open on this day: `activityId` null is the form for a new activity. */
  open: { activityId: string | null } | null;
  /** What was typed in the open form before its card was rebuilt. */
  draft: ActivityFormValues | null;
  onOpen: (activityId: string | null) => void;
  onClose: (focusId: string) => void;
  onDraftChange: (draft: ActivityFormValues) => void;
  /** Re-reads the itinerary: the order of activities and the budget totals come from the backend. */
  onChanged: () => Promise<unknown>;
}

/** ITN-10: the activities of one day, with add, edit and delete. */
export function ActivityList({ itineraryId, day, currency, open, draft, onOpen, onClose, onDraftChange, onChanged }: ActivityListProps) {
  const confirm = useConfirm();
  const toast = useToast();
  const n = day.dayNumber;

  async function remove(activity: Activity) {
    try {
      const deleted = await confirm({
        title: `Delete “${activity.name}”?`,
        message: activityDeletionMessage(activity),
        confirmLabel: 'Delete activity',
        cancelLabel: 'Keep activity',
        destructive: true,
        onConfirm: () => deleteActivity(activity.id),
      });
      if (!deleted) return;
      toast.success('Activity deleted.');
    } catch (failure) {
      const { message, hint } = toFriendlyError(failure);
      toast.error(`${message} ${hint}`);
      // Anything but "already gone" leaves the activity as it was.
      if (!(failure instanceof ApiError && failure.statusCode === 404)) return;
    }
    await onChanged();
  }

  return (
    <div className="activities">
      {day.activities.length > 0 ? (
        <ul className="activity-list" aria-label={`Activities on day ${n}`}>
          {day.activities.map((activity) => (
            <li key={activity.id} className="activity" aria-labelledby={`activity-${activity.id}-name`}>
              <h4 className="activity-name">
                {activity.time ? <span className="activity-time">{activity.time} </span> : null}
                <span id={`activity-${activity.id}-name`}>{activity.name}</span>
              </h4>
              {open?.activityId === activity.id ? (
                <>
                  <ActivityForm
                    label={`Edit activity ${activity.name}`}
                    defaultValues={draft ?? valuesOf(activity)}
                    currency={activity.currency}
                    submitLabel="Save activity"
                    onDraftChange={onDraftChange}
                    onCancel={() => onClose(editActivityButtonId(activity.id))}
                    onSave={async (values) => {
                      await updateActivity(activity.id, toUpdateBody(values));
                      await onChanged();
                      onClose(editActivityButtonId(activity.id));
                      toast.success('Activity saved.');
                    }}
                  />
                  <ActivityPhotos activity={activity} onChanged={onChanged} />
                </>
              ) : (
                <>
                  <ActivityDetails activity={activity} />
                  <div className="row-actions">
                    <button
                      type="button"
                      id={editActivityButtonId(activity.id)}
                      className="btn btn-sm"
                      aria-label={`Edit activity ${activity.name}`}
                      onClick={() => onOpen(activity.id)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-quiet-danger"
                      aria-label={`Delete activity ${activity.name}`}
                      onClick={() => void remove(activity)}
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="field-hint">No activities yet.</p>
      )}

      {open && open.activityId === null ? (
        <>
          <ActivityForm
            label={`Add activity to day ${n}`}
            defaultValues={draft ?? EMPTY_ACTIVITY}
            currency={currency}
            submitLabel="Add activity"
            onDraftChange={onDraftChange}
            onCancel={() => onClose(addActivityButtonId(day.id))}
            onSave={async (values) => {
              await addActivity(itineraryId, day.id, toCreateBody(values));
              await onChanged();
              onClose(addActivityButtonId(day.id));
              toast.success('Activity added.');
            }}
          />
          <p className="field-hint">You can add photos after saving, with Edit.</p>
        </>
      ) : (
        <button
          type="button"
          id={addActivityButtonId(day.id)}
          className="btn btn-sm"
          aria-label={`Add activity to day ${n}`}
          onClick={() => onOpen(null)}
        >
          Add activity
        </button>
      )}
    </div>
  );
}
