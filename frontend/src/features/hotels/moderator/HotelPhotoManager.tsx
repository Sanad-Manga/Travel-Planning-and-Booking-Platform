'use client';

import { ImageUploader, type ImageReference } from '@/components/ImageUploader';
import { removeImage, uploadImage } from '@/api/uploads';
import styles from './hotelModerator.module.css';

export function HotelPhotoManager({
  hotelId,
  images,
  onChange,
}: {
  hotelId: string;
  images: readonly ImageReference[];
  onChange: (update: (images: readonly ImageReference[]) => ImageReference[]) => void;
}) {
  return (
    <div className={styles.card}>
      <h2>Hotel photos</h2>
      <p className={styles.description}>Add up to five photos of your hotel. JPG or PNG, up to 5 MB each.</p>
      <ImageUploader
        label="Hotel photos"
        images={images}
        onChange={onChange}
        upload={(file) => uploadImage({ kind: 'hotel', id: hotelId }, file)}
        remove={(image) => removeImage({ kind: 'hotel', id: hotelId, imageId: image.id })}
      />
    </div>
  );
}
