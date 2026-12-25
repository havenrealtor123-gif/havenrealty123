import { currencyCode } from './format';

/** A currency typed in the profile, as the ISO code to store, or why it is refused. */
export function cleanCurrency(raw: string, country: string): { code: string; error?: string } {
  if (!raw.trim()) return { code: '' };
  const code = currencyCode(raw, country);
  if (!code) return { code: '', error: `Devise « ${raw.trim().slice(0, 20)} » inconnue. Indiquez son code à trois lettres : EUR, USD, CAD, GNF, XOF…` };
  // Without a country, "USD" alone would switch every surface to square feet.
  if (code === 'USD' && !country.trim()) return { code: '', error: 'Indiquez aussi votre pays : il détermine l’unité des surfaces (m² ou pieds carrés).' };
  return { code };
}

/** The database refuses a currency that would falsify the prices of a connected MLS. */
export const currencyError = (message: string): string =>
  message.includes('MLS_CURRENCY') ? 'Votre compte Flexmls est connecté : la devise doit rester celle du MLS. Déconnectez Flexmls avant de la changer.' : message;
