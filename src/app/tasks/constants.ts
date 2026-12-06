// Shared, non-server constants for the tasks screens.
// Kept out of actions.ts because a 'use server' file may only export async functions.

// Task priority, matching the prototype (Haute / Moyenne / Basse).
export const PRIORITIES = ['Haute', 'Moyenne', 'Basse'];

// Task statuses, matching the prototype (À faire / En cours / Terminé).
// The DB uses a boolean `done`; "Terminé" maps to done=true.
export const TASK_STATUSES = ['À faire', 'En cours', 'Terminé'];
