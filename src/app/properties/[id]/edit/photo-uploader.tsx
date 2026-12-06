'use client';

import { useActionState } from 'react';
import { Ico } from '../../../../lib/ui/icons';
import { uploadPropertyPhoto, type PhotoState } from '../../photo-actions';

const initial: PhotoState = {};

/**
 * Photo upload control, styled like the prototype's "Photos de la propriété"
 * card: a bordered `.upload` drop zone with the image icon and the import
 * instructions, then the file input and the "Ajouter la photo" action. One photo
 * per submit (the server action appends to Storage); existing photos with their
 * delete buttons are rendered by the edit page above this control.
 */
export function PhotoUploader({ propertyId }: { propertyId: string }) {
  const [state, action, pending] = useActionState(uploadPropertyPhoto, initial);

  return (
    <form action={action} className="stack">
      <input type="hidden" name="propertyId" value={propertyId} />
      <div className="upload">
        <Ico name="image" />
        <p className="small muted" style={{ margin: '8px 0' }}>
          Importez une image locale (JPEG, PNG, WebP ou AVIF, max. 2 Mo).
        </p>
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/avif" required />
      </div>

      {state.error ? <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p> : null}
      {state.message ? <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p> : null}

      <button type="submit" className="btn primary" disabled={pending} style={{ justifySelf: 'start' }}>
        <Ico name="check" />
        {pending ? 'Envoi…' : 'Ajouter la photo'}
      </button>
    </form>
  );
}
