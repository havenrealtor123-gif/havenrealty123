'use client';

import { useActionState } from 'react';
import { uploadPropertyPhoto, type PhotoState } from '../../photo-actions';

const initial: PhotoState = {};

export function PhotoUploader({ propertyId }: { propertyId: string }) {
  const [state, action, pending] = useActionState(uploadPropertyPhoto, initial);

  return (
    <form action={action} style={{ display: 'grid', gap: 8, maxWidth: 420 }}>
      <input type="hidden" name="propertyId" value={propertyId} />
      <input
        type="file"
        name="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        required
        style={{ padding: 8 }}
      />

      {state.error && <p style={{ color: '#c0262d', margin: 0 }}>{state.error}</p>}
      {state.message && <p style={{ color: '#1a7f37', margin: 0 }}>{state.message}</p>}

      <button type="submit" disabled={pending} style={{ padding: 10, justifySelf: 'start' }}>
        {pending ? 'Envoi…' : 'Ajouter la photo'}
      </button>
    </form>
  );
}
