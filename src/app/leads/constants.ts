// Shared, non-server constants for the leads screens.
// Kept out of actions.ts because a 'use server' file may only export async functions.

export const STAGES = ['Nouveau', 'Contacté', 'Qualifié', 'Visite', 'Négociation', 'Gagné', 'Perdu'];

// Lead temperature, matching the prototype (Chaud / Tiède / Froid).
export const TEMPERATURES = ['Chaud', 'Tiède', 'Froid'];
