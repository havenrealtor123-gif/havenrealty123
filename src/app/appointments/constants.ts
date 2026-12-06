// Shared, non-server constants for the appointments screens.
// Kept out of actions.ts because a 'use server' file may only export async functions.

// Appointment type, matching the prototype (Visite / Appel / Réunion).
export const APPOINTMENT_TYPES = ['Visite', 'Appel', 'Réunion'];
