-- Lead "budget" and AI "score", matching the prototype's lead fields so the
-- Leads list can show Budget + Score IA columns and the "Nouveau prospect" popup
-- can collect them. Typed columns (not JSONB) so they are validated and sortable.
-- budget is in the agent's currency (see getAgentLocale); score is 0–100.

alter table public.leads
  add column if not exists budget numeric not null default 0
    check (budget >= 0),
  add column if not exists score integer not null default 0
    check (score >= 0 and score <= 100);
