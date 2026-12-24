'use client';

import { useActionState } from 'react';
import { FileDrop, SubmitButton } from '../../../../components/form-controls';
import { uploadPropertyPhoto, type PhotoState } from '../../photo-actions';

const initial: PhotoState = {};

/**
 * Photo upload control. One photo per submit (the server action appends to
 * Storage); the edit page lists the existing photos above it.
 */
export function PhotoUploader({ propertyId }: { propertyId: string }) {
  const [state, action] = useActionState(uploadPropertyPhoto, initial);

  return (
    <form action={action} className="stack">
      <input type="hidden" name="propertyId" value={propertyId} />
      <FileDrop
        name="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        required
        label="Choisissez une photo ou déposez-la ici"
        hint="JPEG, PNG, WebP ou AVIF, de préférence moins de 4 Mo"
      />
      {state.error ? <p className="form-msg error" role="alert">{state.error}</p> : null}
      {state.message ? <p className="form-msg ok" role="status">{state.message}</p> : null}
      <div>
        <SubmitButton icon="check" pendingLabel="Envoi…">
          Ajouter la photo
        </SubmitButton>
      </div>
    </form>
  );
}
