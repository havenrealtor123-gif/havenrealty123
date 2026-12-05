'use server';

import { redirect } from 'next/navigation';
import { createClient } from '../../../lib/supabase/server';

/**
 * Handle the public contact form on a tenant's storefront. Visitors are anon and
 * cannot write to leads/inquiries under RLS, so the write goes through the
 * SECURITY DEFINER function `haven_public_contact` (granted to anon), which
 * validates the input, reuses/creates a lead by email, and records the inquiry.
 * On completion we redirect back to the storefront with a status flag.
 */
export async function submitContact(formData: FormData) {
  const tenant = String(formData.get('tenant') ?? '').trim();
  if (!tenant) {
    redirect('/');
  }

  const name = String(formData.get('name') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();
  const message = String(formData.get('message') ?? '').trim();
  const property = String(formData.get('property') ?? '').trim();
  const kind = String(formData.get('kind') ?? 'Contact').trim();

  // Light presence check for a friendly message; the DB function is the source
  // of truth and re-validates everything (email format, lengths, tenant active).
  if (!name || !email || !message) {
    redirect(`/vitrine/${tenant}?error=champs#contact`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('haven_public_contact', {
    target: tenant,
    contact_name: name,
    contact_email: email,
    message,
    contact_phone: phone,
    property: property || null,
    kind,
  });

  if (error || !data) {
    redirect(`/vitrine/${tenant}?error=1#contact`);
  }

  redirect(`/vitrine/${tenant}?sent=1#contact`);
}
