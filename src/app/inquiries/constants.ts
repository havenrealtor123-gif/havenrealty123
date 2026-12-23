// Shared, non-server constants for the inquiries screens.
// Kept out of actions.ts because a 'use server' file may only export async functions.

export const KINDS = ['Contact', 'Visite', 'Vente / estimation'];

// Triage states for a received inquiry (see migration 20261205000600).
export const INQUIRY_STATUSES = ['Nouvelle', 'En cours', 'Traitée'];

/** What the visitor chose in a micropage popup, or '' for the other forms. */
export function requestSummary(details: unknown): string {
  const d = (details && typeof details === 'object' ? details : {}) as Record<string, unknown>;
  if (typeof d.visitDate === 'string') return `Souhaitée le ${d.visitDate.split('-').reverse().join('/')}${typeof d.visitTime === 'string' ? ` à ${d.visitTime}` : ''}`;
  return typeof d.reason === 'string' ? `Motif : ${d.reason}` : '';
}
