import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '../../../../lib/supabase/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { AppShell } from '../../../../components/app-shell';
import { getShellData } from '../../../../lib/ui/shell-data';
import { getAgentLocale } from '../../../../lib/ui/locale';
import { PageHead, Card, Empty } from '../../../../lib/ui/primitives';
import { Ico } from '../../../../lib/ui/icons';
import { PropertyEditForm, type PropertyValues } from './edit-form';
import { PhotoUploader } from './photo-uploader';
import { deletePropertyPhoto } from '../../photo-actions';

export const metadata: Metadata = { title: 'Modifier la propriété — Haven' };

const BUCKET = 'haven-media';

export default async function EditPropertyPage({ params }: PageProps<'/properties/[id]/edit'>) {
  const { id } = await params;
  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data } = await supabase
    .from('properties')
    .select('tenant_id, id, address, city, state, zip, type, status, transaction, price, surface, bedrooms, baths, description, published, title, neighborhood, rooms, location_mode, latitude, longitude, area_latitude, area_longitude')
    .eq('id', id)
    .maybeSingle();
  if (!data) notFound();
  const row = data as PropertyValues & { tenant_id: string; published: boolean };
  const { currency, unit } = await getAgentLocale();

  const admin = createAdminClient();
  const prefix = `${row.tenant_id}/properties/${id}`;
  const { data: files } = await admin.storage.from(BUCKET).list(prefix, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
  const paths = (files ?? []).filter((f) => f.id !== null).map((f) => `${prefix}/${f.name}`);
  let photos: { path: string; url: string }[] = [];
  if (paths.length > 0) {
    const { data: signed } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
    photos = (signed ?? []).filter((s) => s.signedUrl && s.path).map((s) => ({ path: s.path as string, url: s.signedUrl as string }));
  }

  return (
    <AppShell active="properties" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title="Modifier la propriété"
        desc={row.address}
        actions={
          <Link className="btn" href={`/properties/${row.id}`}>
            <Ico name="left" />
            Retour
          </Link>
        }
      />
      <div className="grid two">
        <div className="stack">
          <Card title="Informations principales">
            <PropertyEditForm property={row} currency={currency} unit={unit} />
          </Card>
        </div>
        <div className="stack" style={{ alignContent: 'start' }}>
          <Card title="Photos de la propriété" sub={`${photos.length} photo(s)`}>
            {photos.length === 0 ? (
              <Empty>Aucune photo pour l’instant.</Empty>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 12 }}>
                {photos.map((ph) => (
                  <div key={ph.path} style={{ display: 'grid', gap: 6, justifyItems: 'center' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ph.url}
                      alt="Photo de la propriété"
                      style={{ width: 170, height: 128, objectFit: 'cover', borderRadius: 8, display: 'block', border: '1px solid var(--line)' }}
                    />
                    <form action={deletePropertyPhoto}>
                      <input type="hidden" name="path" value={ph.path} />
                      <input type="hidden" name="propertyId" value={id} />
                      <button type="submit" className="btn ghost danger">
                        <Ico name="trash" sm />
                        Supprimer
                      </button>
                    </form>
                  </div>
                ))}
              </div>
            )}
            <PhotoUploader propertyId={id} />
            <p className="small muted" style={{ marginTop: 10 }}>
              Sans photo, une illustration intégrée sera utilisée.
            </p>
          </Card>

          <Card title="Publication">
            <p className="muted small" style={{ marginBottom: 15 }}>
              Enregistrez le bien en privé ou publiez-le sur votre site public. La publication est distincte du statut commercial.
            </p>
            <div className="form-field">
              <label htmlFor="pe-visibility">Visibilité</label>
              {/* Associated with the edit form via the HTML `form` attribute. */}
              <select id="pe-visibility" name="visibility" form="property-edit" defaultValue={row.published ? 'public' : 'private'}>
                <option value="private">Non publié</option>
                <option value="public">Publié sur mon site</option>
              </select>
            </div>
            <p className="tiny muted" style={{ margin: '8px 0 14px' }}>
              Seuls les biens actifs ou sous contrat peuvent être publiés.
            </p>
            <button type="submit" form="property-edit" className="btn primary block">
              <Ico name="check" />
              Enregistrer les modifications
            </button>
            <div style={{ marginTop: 8 }}>
              <Link className="btn block" href={`/properties/${row.id}`}>
                Annuler
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
