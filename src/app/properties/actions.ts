'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '../../lib/supabase/server';

export type PropertyState = { error?: string; message?: string };

const STATUSES = ['Actif', 'Sous contrat', 'Brouillon', 'Vendu', 'Loué', 'Archivé'];
const TRANSACTIONS = ['Vente', 'Location'];

export async function addProperty(_prev: PropertyState, formData: FormData): Promise<PropertyState> {
  const address = String(formData.get('address') ?? '').trim();
  const city = String(formData.get('city') ?? '').trim();
  const transaction = String(formData.get('transaction') ?? '');
  const status = String(formData.get('status') ?? '');
  const price = Number(String(formData.get('price') ?? '').trim());

  if (!address || !city) return { error: 'Adresse et ville sont requises.' };
  if (!TRANSACTIONS.includes(transaction)) return { error: 'Type de transaction invalide.' };
  if (!STATUSES.includes(status)) return { error: 'Statut invalide.' };
  if (!Number.isFinite(price) || price < 0) return { error: 'Prix invalide.' };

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

  // id is a text column without a default, so generate one.
  const { error } = await supabase.from('properties').insert({
    tenant_id: tenantId,
    id: crypto.randomUUID(),
    address,
    city,
    transaction,
    status,
    price,
  });
  if (error) return { error: error.message };

  revalidatePath('/properties');
  return { message: 'Propriété ajoutée.' };
}
