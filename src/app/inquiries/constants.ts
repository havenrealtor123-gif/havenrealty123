// Shared, non-server constants for the inquiries screens.
// Kept out of actions.ts because a 'use server' file may only export async functions.

export const KINDS = ['Contact', 'Visite', 'Vente / estimation'];

// Triage states for a received inquiry (see migration 20261205000600).
export const INQUIRY_STATUSES = ['Nouvelle', 'En cours', 'Traitée'];
