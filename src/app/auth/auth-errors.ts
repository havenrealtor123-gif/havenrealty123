// Supabase Auth answers in English: the sign-in and sign-up pages show these instead.
// Codes: https://supabase.com/docs/guides/auth/debugging/error-codes
const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Email ou mot de passe incorrect.',
  email_not_confirmed: 'Votre adresse email n’est pas encore confirmée. Ouvrez le lien reçu par email.',
  user_banned: 'Ce compte est suspendu.',
  user_already_exists: 'Un compte existe déjà avec cette adresse email.',
  email_exists: 'Un compte existe déjà avec cette adresse email.',
  weak_password: 'Ce mot de passe est trop faible. Choisissez-en un plus long ou plus varié.',
  email_address_invalid: 'Cette adresse email n’est pas valide.',
  validation_failed: 'Vérifiez l’adresse email et le mot de passe.',
  signup_disabled: 'La création de compte est fermée pour le moment.',
  over_request_rate_limit: 'Trop de tentatives. Patientez quelques minutes, puis réessayez.',
  over_email_send_rate_limit: 'Trop de tentatives. Patientez quelques minutes, puis réessayez.',
};

export function authMessage(error: { code?: string }): string {
  return MESSAGES[error.code ?? ''] ?? 'Une erreur est survenue. Réessayez dans un instant.';
}
