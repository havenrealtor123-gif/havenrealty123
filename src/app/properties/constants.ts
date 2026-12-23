// Shared, non-server constants for the properties screens.
// Kept out of actions.ts because a 'use server' file may only export async functions.

export const STATUSES = ['Actif', 'Sous contrat', 'Brouillon', 'Vendu', 'Loué', 'Archivé'];
export const TRANSACTIONS = ['Vente', 'Location'];

// Property type, matching the prototype (Maison / Condo / Townhouse / Appartement),
// plus Villa and Terrain.
export const TYPES = ['Maison', 'Condo', 'Townhouse', 'Appartement', 'Villa', 'Terrain'];
