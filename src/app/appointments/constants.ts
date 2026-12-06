// Shared, non-server constants for the appointments screens.
// Kept out of actions.ts because a 'use server' file may only export async functions.

// Appointment type, matching the prototype (Visite / Appel / Réunion).
export const APPOINTMENT_TYPES = ['Visite', 'Appel', 'Réunion'];

// A lead option for the "Prospect" selector in the event popup / forms.
export type LeadOption = { id: string; name: string };
