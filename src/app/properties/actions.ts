'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { STATUSES, TRANSACTIONS, TYPES } from './constants';

export type PropertyState = { error?: string; message?: string };

type PropertyFields = {
  address: string;
  city: string;
  state: string;
  zip: string;
  type: string;
  transaction: string;
  status: string;
  price: number;
  surface: number | null;
  bedrooms: number | null;
  baths: number | null;
  description: string;
};

/** Read and validate the property form fields shared by add and update. */
function parseProperty(formData: FormData): { fields: PropertyFields } | { error: string } {
  const address = String(formData.get('address') ?? '').trim();
  const city = String(formData.get('city') ?? '').trim();
  const state = String(formData.get('state') ?? '').trim();
  const zip = String(formData.get('zip') ?? '').trim();
  const type = String(formData.get('type') ?? 'Maison');
  const transaction = String(formData.get('transaction') ?? '');
  const status = String(formData.get('status') ?? '');
  const price = Number(String(formData.get('price') ?? '').trim());
  const description = String(formData.get('description') ?? '').trim();

  // surface, bedrooms and baths are optional; an empty field means "unset" (null).
  const surfaceRaw = String(formData.get('surface') ?? '').trim();
  const bedroomsRaw = String(formData.get('bedrooms') ?? '').trim();
  const bathsRaw = String(formData.get('baths') ?? '').trim();
  const surface = surfaceRaw === '' ? null : Number(surfaceRaw);
  const bedrooms = bedroomsRaw === '' ? null : Number(bedroomsRaw);
  const baths = bathsRaw === '' ? null : Number(bathsRaw);

  if (!address || !city) return { error: 'Adresse et ville sont requises.' };
  if (!TYPES.includes(type)) return { error: 'Type de bien invalide.' };
  if (!TRANSACTIONS.includes(transaction)) return { error: 'Type de transaction invalide.' };
  if (!STATUSES.includes(status)) return { error: 'Statut invalide.' };
  if (!Number.isFinite(price) || price < 0) return { error: 'Prix invalide.' };
  if (surface !== null && (!Number.isFinite(surface) || surface < 0)) return { error: 'Surface invalide.' };
  if (bedrooms !== null && (!Number.isInteger(bedrooms) || bedrooms < 0)) return { error: 'Nombre de chambres invalide.' };
  if (baths !== null && (!Number.isFinite(baths) || baths < 0)) return { error: 'Nombre de salles de bain invalide.' };

  return { fields: { address, city, state, zip, type, transaction, status, price, surface, bedrooms, baths, description } };
}

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

/** Append one entry to a property's JSONB activity journal (read-modify-write,
 * RLS-scoped). Best-effort: a journal failure never blocks the main change. */
async function pushHistory(supabase: SupabaseServer, id: string, text: string): Promise<void> {
  const { data } = await supabase.from('properties').select('history').eq('id', id).maybeSingle();
  const current = (data as { history?: unknown } | null)?.history;
  const history = Array.isArray(current) ? current : [];
  history.push({ text, at: new Date().toISOString() });
  await supabase.from('properties').update({ history }).eq('id', id);
}

export async function addProperty(_prev: PropertyState, formData: FormData): Promise<PropertyState> {
  const parsed = parseProperty(formData);
  if ('error' in parsed) return { error: parsed.error };

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnecte-toi.' };

  // The property must carry a tenant_id the user can edit (RLS enforces it).
  const { data: membership } = await supabase
    .from('tenant_members')
    .select('tenant_id')
    .limit(1)
    .maybeSingle();
  const tenantId = (membership as { tenant_id?: string } | null)?.tenant_id;
  if (!tenantId) return { error: 'Aucun espace associé à ce compte.' };

  // Visibilité choisie au formulaire. La contrainte DB n'autorise la publication
  // que pour un bien « Actif » ou « Sous contrat » : si ce n'est pas le cas, on
  // crée le bien non publié (comme le prototype, où seuls ces statuts sont publiables).
  const wantPublished = String(formData.get('visibility') ?? '') === 'public';
  const canPublish = parsed.fields.status === 'Actif' || parsed.fields.status === 'Sous contrat';

  // id is a text column without a default, so generate one.
  const { error } = await supabase.from('properties').insert({
    tenant_id: tenantId,
    id: crypto.randomUUID(),
    ...parsed.fields,
    published: wantPublished && canPublish,
    history: [{ text: 'Bien créé', at: new Date().toISOString() }],
  });
  if (error) return { error: error.message };

  revalidatePath('/properties');
  return { message: 'Propriété ajoutée.' };
}

export async function updateProperty(_prev: PropertyState, formData: FormData): Promise<PropertyState> {
  const id = String(formData.get('id') ?? '');
  if (!id) return { error: 'Identifiant manquant.' };

  const parsed = parseProperty(formData);
  if ('error' in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Session expirée, reconnecte-toi.' };

  // Visibilité choisie au formulaire (carte Publication). La contrainte DB
  // n'autorise la publication que pour un bien « Actif » ou « Sous contrat ».
  const wantPublished = String(formData.get('visibility') ?? '') === 'public';
  const canPublish = parsed.fields.status === 'Actif' || parsed.fields.status === 'Sous contrat';
  const patch: Record<string, unknown> = { ...parsed.fields, published: wantPublished && canPublish };

  const { data: updated, error } = await supabase.from('properties').update(patch).eq('id', id).select('id').maybeSingle();
  if (error) return { error: error.message };
  if (!updated) return { error: 'Bien introuvable ou accès refusé.' };

  await pushHistory(supabase, id, 'Fiche mise à jour');
  revalidatePath('/properties');
  redirect('/properties');
}

/**
 * Delete a property. RLS restricts the delete to the user's own tenant, so
 * matching on id alone is safe (ids are generated UUIDs).
 */
export async function deleteProperty(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  if (!id) return;

  const supabase = await createClient();
  await supabase.from('properties').delete().eq('id', id);
  revalidatePath('/properties');
  // Works from both the list and a property's detail page (now gone).
  redirect('/properties');
}

/**
 * Publish or unpublish a property. The DB only allows publishing a property
 * whose status is 'Actif' or 'Sous contrat', so pre-check before publishing and
 * surface a message instead of letting the constraint fail.
 */
export async function togglePublish(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const publish = String(formData.get('publish') ?? '') === 'true';
  if (!id) return;

  const supabase = await createClient();

  if (publish) {
    const { data } = await supabase.from('properties').select('status').eq('id', id).maybeSingle();
    const status = (data as { status?: string } | null)?.status;
    if (status !== 'Actif' && status !== 'Sous contrat') {
      redirect('/properties?error=publish');
    }
  }

  await supabase.from('properties').update({ published: publish }).eq('id', id);
  await pushHistory(supabase, id, publish ? 'Publié sur le site' : 'Dépublié du site');
  revalidatePath('/properties');
  revalidatePath(`/properties/${id}`);
}

/**
 * Change a property's commercial status from the detail page. Mirrors the
 * publish constraint (a non-Actif/Sous contrat status can't stay published), and
 * logs the change in the property's journal. Bound directly to a <form action>;
 * RLS scopes the update to the user's tenant.
 */
export async function setPropertyStatus(formData: FormData): Promise<void> {
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  if (!id || !STATUSES.includes(status)) return;

  const supabase = await createClient();
  const patch: Record<string, unknown> = { status };
  // The DB only allows a published property to be 'Actif' or 'Sous contrat'.
  if (status !== 'Actif' && status !== 'Sous contrat') patch.published = false;

  await supabase.from('properties').update(patch).eq('id', id);
  await pushHistory(supabase, id, `Statut : ${status}`);
  revalidatePath('/properties');
  revalidatePath(`/properties/${id}`);
}
