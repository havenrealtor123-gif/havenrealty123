// Shared, non-server constants for the leads screens.
// Kept out of actions.ts because a 'use server' file may only export async functions.

export const STAGES = ['Nouveau', 'Contacté', 'Qualifié', 'Visite', 'Négociation', 'Sous contrat', 'Gagné', 'Perdu'];

// Lead temperature, matching the prototype (Chaud / Tiède / Froid).
export const TEMPERATURES = ['Chaud', 'Tiède', 'Froid'];

// Lead source options offered in the "Nouveau prospect" popup, like the prototype.
// The DB column is free text, so other values stored elsewhere still display fine.
export const SOURCES = ['Zillow', 'Site web', 'Recommandation', 'Realtor.com', 'Facebook', 'Autre'];
