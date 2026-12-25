'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '../../lib/supabase/server';
import { authMessage } from './auth-errors';

export type AuthState = { error?: string; message?: string };

function readCredentials(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  return { email, password };
}

/**
 * Sign in with email + password. Used with `useActionState`, so it takes the
 * previous state and the submitted form data. On success it refreshes the
 * layout cache and redirects to /account; on failure it returns an error to
 * show in the form.
 */
export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password } = readCredentials(formData);
  if (!email || !password) {
    return { error: 'Email et mot de passe sont requis.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: authMessage(error) };
  }
  const { data: memberships } = await supabase.from('tenant_members').select('tenant_id').limit(1);
  if (!memberships?.length) {
    await supabase.auth.signOut();
    return { error: 'Cet espace est suspendu ou son abonnement ne permet plus l’accès.' };
  }

  // redirect() throws internally, so keep it out of any try/catch above.
  revalidatePath('/', 'layout');
  redirect('/account');
}

/**
 * Create an account with email + password. This project requires email
 * confirmation, so on success the user must click the link in their inbox
 * before they can sign in.
 */
export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { email, password } = readCredentials(formData);
  if (!email || !password) {
    return { error: 'Email et mot de passe sont requis.' };
  }
  if (password.length < 6) {
    return { error: 'Le mot de passe doit faire au moins 6 caractères.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    return { error: authMessage(error) };
  }

  // When email confirmation is disabled, signUp returns an active session and
  // the user is already signed in, so go straight to /account. When it is
  // enabled there is no session yet and the user must confirm by email first.
  if (data.session) {
    revalidatePath('/', 'layout');
    redirect('/account');
  }

  return {
    message: 'Compte créé. Vérifiez votre boîte mail pour confirmer votre adresse, puis connectez-vous.',
  };
}

/**
 * Change the signed-in user's password. Used with `useActionState`. Requires an
 * active session (the account page is already protected, but we re-check here so
 * the action is safe on its own). No email is involved — this is an in-app change
 * for a logged-in user, unlike a reset-by-email flow (which needs SMTP).
 */
export async function changePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirm') ?? '');

  if (password.length < 6) {
    return { error: 'Le mot de passe doit faire au moins 6 caractères.' };
  }
  if (password !== confirm) {
    return { error: 'Les deux mots de passe ne correspondent pas.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'Session expirée. Reconnectez-vous, puis réessayez.' };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.message };
  }

  return { message: 'Mot de passe mis à jour.' };
}

/** Sign out and return to the login page. Bound directly to a <form action>. */
export async function signout(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/auth/login');
}
