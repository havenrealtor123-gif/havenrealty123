/**
 * Centralised Claude configuration for the assistant, server-side only.
 *
 * The model is set by ANTHROPIC_MODEL (default: Claude Haiku 4.5, the cheapest
 * model), so the deployment can switch models without a code change. The
 * request stays deliberately minimal — no effort/thinking budget and no
 * server-side fallback — so it is valid on Haiku (which rejects `effort`) as
 * well as on the larger models, and so the token footprint stays small.
 */

export const DEFAULT_MODEL = 'claude-haiku-4-5';

export function getModel(): string {
  const configured = process.env.ANTHROPIC_MODEL?.trim();
  return configured && configured !== '' ? configured : DEFAULT_MODEL;
}

/** Ceiling on a single LLM answer. Enough for an email or a full property
 * description with a couple of variants, capped to limit cost. */
export const MAX_TOKENS = 3500;

/** How much conversation we replay to the model. Only the most recent turns
 * are useful for the assistant, and a short window keeps input tokens low. */
export const MAX_HISTORY = 12;
export const MAX_CHARS = 5000;
