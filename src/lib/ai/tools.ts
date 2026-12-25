import type Anthropic from '@anthropic-ai/sdk';
import type { AgentContext } from './context';
import { STAGES } from '../../app/leads/constants';
import { INQUIRY_STATUSES, KINDS } from '../../app/inquiries/constants';
import { CALCULATOR_NAMES, CALCULATOR_TOOLS, runCalculator } from './calculators';
import { cleanCurrency, currencyError } from '../ui/currency';
import { MLS_TOOL, runMlsTool } from '../mls/ai';

export const PROPERTY_STATUSES = ['Actif', 'Sous contrat', 'Brouillon', 'Vendu', 'Loué', 'Archivé'];

/** Hard ceiling on how many rows any single tool may return to the model. */
const MAX_ROWS = 50;
const limitOf = (input: Record<string, unknown>, fallback = 20) => {
  const n = Number(input.limit);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.trunc(n), MAX_ROWS) : fallback;
};
/** Strip characters that would break PostgREST's or()/ilike filter syntax. */
const safe = (value: unknown) =>
  String(value ?? '')
    .replace(/[,()%*\\]/g, '')
    .trim();
const str = (value: unknown) => String(value ?? '').trim();

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// Read tools. Executed immediately; every query runs through the user's own
// Supabase client, so RLS scopes it to their tenant.
// ---------------------------------------------------------------------------

export const READ_TOOLS: Anthropic.Tool[] = [
  {
    name: 'get_dashboard_statistics',
    description:
      "Chiffres clés de l'espace de travail : nombre de biens (total et publiés), de leads (et leur répartition par étape), de tâches ouvertes et en retard, de rendez-vous à venir, de demandes (et nouvelles), valeur du portefeuille et taux de conversion. À utiliser pour toute question de synthèse ou de performance.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'search_leads',
    description:
      "Rechercher et filtrer les leads (ce sont aussi les contacts du CRM). Permet de lister les leads d'une étape, ceux assignés à l'agent connecté, les non assignés, ceux d'un canal d'acquisition, ou les leads inactifs (sans tâche, rendez-vous ni demande depuis N jours).",
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Texte recherché dans le nom ou l’email.' },
        stage: { type: 'string', enum: STAGES, description: 'Étape du pipeline.' },
        assignee: {
          type: 'string',
          enum: ['me', 'unassigned', 'any'],
          description: "'me' = assigné à l'agent connecté, 'unassigned' = non assigné.",
        },
        assignee_email: { type: 'string', description: "Email d'un membre de l'équipe." },
        inactive_days: {
          type: 'number',
          description: 'Ne garder que les leads sans aucune activité depuis ce nombre de jours (relances à faire).',
        },
        source: { type: 'string', description: "Canal d'acquisition exact (ex. Vitrine)." },
        limit: { type: 'number', description: 'Nombre maximum de leads (défaut 20, maximum 50).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_lead_details',
    description:
      "Fiche complète d'un lead : coordonnées, étape, source, notes, agent assigné, et tout son historique (tâches, rendez-vous, demandes reçues). À utiliser avant de résumer un lead, de préparer une relance ou de proposer une prochaine action.",
    input_schema: {
      type: 'object',
      properties: {
        lead_id: { type: 'string', description: 'Identifiant du lead.' },
        email: { type: 'string', description: 'Email du lead, si l’identifiant est inconnu.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'search_properties',
    description:
      'Rechercher et filtrer les biens du portefeuille : ville, statut, vente ou location, publication sur la vitrine, prix, surface, nombre de chambres.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Texte recherché dans l’adresse ou la ville.' },
        city: { type: 'string' },
        status: { type: 'string', enum: PROPERTY_STATUSES },
        transaction: { type: 'string', enum: ['Vente', 'Location'] },
        published: { type: 'boolean', description: 'true = uniquement les biens publiés sur la vitrine publique.' },
        min_price: { type: 'number' },
        max_price: { type: 'number' },
        min_surface: { type: 'number' },
        min_bedrooms: { type: 'number' },
        limit: { type: 'number', description: 'Défaut 20, maximum 50.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_property_details',
    description:
      "Fiche complète d'un bien : adresse, ville, statut, transaction, prix, surface, chambres, description, publication, et demandes reçues sur ce bien. Seules ces informations existent dans le CRM : ne jamais en inventer d'autres.",
    input_schema: {
      type: 'object',
      properties: { property_id: { type: 'string' } },
      required: ['property_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_tasks',
    description: 'Lister les tâches : à faire, terminées, en retard, par lead ou par agent assigné.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['open', 'done', 'any'], description: 'Défaut : open.' },
        assignee: { type: 'string', enum: ['me', 'unassigned', 'any'] },
        assignee_email: { type: 'string' },
        due_before: { type: 'string', description: 'Date AAAA-MM-JJ : ne garder que les échéances antérieures.' },
        due_after: { type: 'string', description: 'Date AAAA-MM-JJ.' },
        lead_id: { type: 'string' },
        limit: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_calendar_events',
    description:
      'Lister les rendez-vous du calendrier sur une période. Sans période, retourne les rendez-vous à venir.',
    input_schema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Date ou date-heure ISO de début de période.' },
        to: { type: 'string', description: 'Date ou date-heure ISO de fin de période.' },
        status: { type: 'string', enum: ['open', 'done', 'any'], description: 'Défaut : any.' },
        lead_id: { type: 'string' },
        limit: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_inquiries',
    description:
      'Lister les demandes reçues (formulaire de contact de la vitrine ou saisie manuelle) : contact, visite, estimation, avec leur statut de traitement.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: INQUIRY_STATUSES },
        kind: { type: 'string', enum: KINDS },
        lead_id: { type: 'string' },
        limit: { type: 'number' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_reports',
    description:
      "Rapports agrégés : leads par étape, leads par canal d'acquisition, biens par statut, demandes par semaine sur les dernières semaines, taux de conversion, valeur du portefeuille par statut.",
    input_schema: {
      type: 'object',
      properties: {
        weeks: { type: 'number', description: 'Nombre de semaines pour l’historique des demandes (défaut 8, max 26).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_team_members',
    description:
      "Membres de l'espace de travail avec leur email et leur rôle (propriétaire, éditeur, lecteur). Utile pour assigner un lead ou une tâche.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_agent_jurisdiction',
    description:
      "Localisation professionnelle de l'agent connecté (pays, État/région, ville, comté, zone d'activité, devise, langue, système fiscal, règles locales, licences). À consulter avant toute réponse juridique, fiscale, financière ou de marché pour appliquer la bonne juridiction.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

// ---------------------------------------------------------------------------
// Write tools. These are NEVER executed when the model calls them: the route
// answers "en attente de confirmation" and surfaces the proposal in the UI.
// They run only from /api/assistant/confirm, after the agent confirms.
// ---------------------------------------------------------------------------

export const WRITE_TOOLS: Anthropic.Tool[] = [
  {
    name: 'create_lead',
    description: 'Préparer la création d’un lead. Nécessite la confirmation explicite de l’agent.',
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        email: { type: 'string' },
        phone: { type: 'string' },
        stage: { type: 'string', enum: STAGES },
        source: { type: 'string' },
        notes: { type: 'string' },
        assignee_email: { type: 'string', description: "Email du membre à qui assigner le lead, ou 'me'." },
      },
      required: ['name', 'email'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_lead_status',
    description:
      'Préparer le changement d’étape d’un lead dans le pipeline. Nécessite la confirmation explicite de l’agent.',
    input_schema: {
      type: 'object',
      properties: { lead_id: { type: 'string' }, stage: { type: 'string', enum: STAGES } },
      required: ['lead_id', 'stage'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_task',
    description: 'Préparer la création d’une tâche de suivi. Nécessite la confirmation explicite de l’agent.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        due: { type: 'string', description: 'Échéance au format AAAA-MM-JJ.' },
        lead_id: { type: 'string' },
        assignee_email: { type: 'string', description: "Email du membre, ou 'me'." },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_appointment',
    description: 'Préparer la création d’un rendez-vous. Nécessite la confirmation explicite de l’agent.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        starts_at: { type: 'string', description: 'Date et heure ISO locale (ex. 2026-12-10T10:00).' },
        lead_id: { type: 'string' },
      },
      required: ['title', 'starts_at'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_note',
    description:
      'Préparer l’ajout d’une note horodatée aux notes d’un lead (compte rendu d’appel, information recueillie). Nécessite la confirmation explicite de l’agent.',
    input_schema: {
      type: 'object',
      properties: { lead_id: { type: 'string' }, text: { type: 'string' } },
      required: ['lead_id', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_draft_email',
    description:
      "Préparer l’enregistrement d’un brouillon d’email dans les notes du lead. N'envoie jamais d'email : l'envoi n'est pas branché dans Haven, l'agent copie le texte dans sa messagerie. Nécessite la confirmation explicite de l’agent.",
    input_schema: {
      type: 'object',
      properties: { lead_id: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } },
      required: ['lead_id', 'subject', 'body'],
      additionalProperties: false,
    },
  },
  {
    name: 'link_lead_to_property',
    description:
      'Préparer l’association d’un lead à un bien, enregistrée comme note sur la fiche du lead. Nécessite la confirmation explicite de l’agent.',
    input_schema: {
      type: 'object',
      properties: { lead_id: { type: 'string' }, property_id: { type: 'string' } },
      required: ['lead_id', 'property_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_contact',
    description:
      'Préparer la modification des coordonnées d’un contact (= un lead) : nom, email, téléphone ou source. Ne fournir que les champs à changer. Nécessite la confirmation explicite de l’agent.',
    input_schema: {
      type: 'object',
      properties: {
        lead_id: { type: 'string' },
        name: { type: 'string' },
        email: { type: 'string' },
        phone: { type: 'string' },
        source: { type: 'string' },
      },
      required: ['lead_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_agent_jurisdiction',
    description:
      "Préparer la mise à jour de la localisation professionnelle de l'agent connecté (sa propre juridiction). Ne fournir que les champs à changer. Nécessite la confirmation explicite de l'agent.",
    input_schema: {
      type: 'object',
      properties: {
        country: { type: 'string' },
        region: { type: 'string', description: 'État, région ou province.' },
        city: { type: 'string' },
        county: { type: 'string', description: 'Comté ou département.' },
        activity_zone: { type: 'string' },
        currency: { type: 'string', description: 'Code devise ISO (EUR, USD, GNF…).' },
        language: { type: 'string' },
        tax_system: { type: 'string' },
        local_rules: { type: 'string' },
        licenses: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
];

export const ALL_TOOLS: Anthropic.Tool[] = [...READ_TOOLS, ...CALCULATOR_TOOLS, ...WRITE_TOOLS];
/** The MLS search exists only for an agent whose MLS allows it. */
export const toolsFor = (ctx: AgentContext): Anthropic.Tool[] => (ctx.mls.link ? [...ALL_TOOLS, MLS_TOOL] : ALL_TOOLS);
/** Pattern of the listing ids the assistant must not see ('' matches none). */
export const hiddenIds = (ctx: AgentContext): string => (ctx.mls.hidden ? 'mls-%' : '');
const WRITE_NAMES = new Set(WRITE_TOOLS.map((t) => t.name));
export const isWriteTool = (name: string) => WRITE_NAMES.has(name);

// ---------------------------------------------------------------------------
// Read-tool execution
// ---------------------------------------------------------------------------

type Input = Record<string, unknown>;

/** Apply the shared "me / unassigned / a member" assignee filter. */
function applyAssignee<T extends { eq: (c: string, v: unknown) => T; is: (c: string, v: null) => T }>(
  query: T,
  input: Input,
  ctx: AgentContext,
): T {
  const assignee = str(input.assignee);
  const email = str(input.assignee_email).toLowerCase();
  if (email) {
    const member = ctx.members.find((m) => m.email.toLowerCase() === email);
    // An unknown email must not silently widen the result set.
    return query.eq('assigned_to', member?.user_id ?? '00000000-0000-0000-0000-000000000000');
  }
  if (assignee === 'me') return query.eq('assigned_to', ctx.userId);
  if (assignee === 'unassigned') return query.is('assigned_to', null);
  return query;
}

const emailOf = (ctx: AgentContext, userId: string | null) =>
  userId ? ctx.members.find((m) => m.user_id === userId)?.email ?? null : null;

/** Monday 00:00 of the week containing `d` (same convention as /account). */
function startOfWeek(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Count rows by a key against a fixed set of buckets, keeping the rest apart. */
function tally(rows: Input[], key: string, keys: string[]) {
  const counts: Record<string, number> = Object.fromEntries(keys.map((k) => [k, 0]));
  let others = 0;
  for (const r of rows) {
    const v = String(r[key] ?? '');
    if (v in counts) counts[v] += 1;
    else others += 1;
  }
  return others > 0 ? { ...counts, Autres: others } : counts;
}

/**
 * Last activity date per lead, derived from tasks (due), appointments
 * (starts_at) and inquiries (created_at). Backs search_leads' inactive_days.
 */
async function lastActivityByLead(ctx: AgentContext): Promise<Map<string, string>> {
  const [tasks, appts, inqs] = await Promise.all([
    ctx.supabase.from('tasks').select('lead_id, due').not('lead_id', 'is', null),
    ctx.supabase.from('appointments').select('lead_id, starts_at').not('lead_id', 'is', null),
    ctx.supabase.from('inquiries').select('lead_id, created_at'),
  ]);
  const map = new Map<string, string>();
  const put = (leadId: unknown, date: unknown) => {
    const id = String(leadId ?? '');
    const value = String(date ?? '');
    if (!id || !value) return;
    const previous = map.get(id);
    if (!previous || value > previous) map.set(id, value);
  };
  for (const r of (tasks.data ?? []) as Input[]) put(r.lead_id, r.due);
  for (const r of (appts.data ?? []) as Input[]) put(r.lead_id, r.starts_at);
  for (const r of (inqs.data ?? []) as Input[]) put(r.lead_id, r.created_at);
  return map;
}

/** Resolve lead ids to display names in one query. */
async function leadNames(ctx: AgentContext, rows: Input[], key = 'lead_id'): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((r) => String(r[key] ?? '')).filter(Boolean))];
  const names = new Map<string, string>();
  if (ids.length === 0) return names;
  const { data } = await ctx.supabase.from('leads').select('id, name').in('id', ids);
  for (const l of (data ?? []) as Input[]) names.set(String(l.id), String(l.name));
  return names;
}

/**
 * Run a read tool and return the JSON the model will see. Failures come back as
 * `{ erreur: ... }` instead of throwing, so one failing tool never breaks the
 * conversation.
 */
export async function runReadTool(name: string, rawInput: unknown, ctx: AgentContext): Promise<unknown> {
  const input = (rawInput ?? {}) as Input;
  const db = ctx.supabase;
  const noMls = hiddenIds(ctx);
  if (name === MLS_TOOL.name) return runMlsTool(input, ctx.mls);

  // Deterministic calculators run with no DB access.
  if (CALCULATOR_NAMES.has(name)) return runCalculator(name, rawInput);

  switch (name) {
    case 'get_agent_jurisdiction': {
      const j = ctx.jurisdiction;
      if (!j || [j.country, j.region, j.city].every((v) => !v)) {
        return {
          renseignee: false,
          message:
            "La localisation professionnelle de l'agent n'est pas renseignée. Demander la juridiction avant toute réponse juridique/fiscale/marché, et inviter l'agent à la compléter dans « Mon compte ».",
        };
      }
      return {
        renseignee: true,
        pays: j.country || null,
        region_etat: j.region || null,
        ville: j.city || null,
        comte_departement: j.county || null,
        zone_activite: j.activity_zone || null,
        devise: j.currency || null,
        langue: j.language || null,
        systeme_fiscal: j.tax_system || null,
        regles_locales: j.local_rules || null,
        licences: j.licenses || null,
      };
    }
    case 'get_dashboard_statistics': {
      const nowIso = new Date().toISOString();
      const today = nowIso.slice(0, 10);
      const [props, pub, leads, tasksOpen, overdue, appts, inqs, newInqs, stageRows, priceRows] = await Promise.all([
        db.from('properties').select('*', { count: 'exact', head: true }).not('id', 'like', noMls),
        db.from('properties').select('*', { count: 'exact', head: true }).eq('published', true).not('id', 'like', noMls),
        db.from('leads').select('*', { count: 'exact', head: true }),
        db.from('tasks').select('*', { count: 'exact', head: true }).eq('done', false),
        db.from('tasks').select('*', { count: 'exact', head: true }).eq('done', false).lt('due', today),
        db.from('appointments').select('*', { count: 'exact', head: true }).eq('done', false).gte('starts_at', nowIso),
        db.from('inquiries').select('*', { count: 'exact', head: true }),
        db.from('inquiries').select('*', { count: 'exact', head: true }).eq('status', 'Nouvelle'),
        db.from('leads').select('stage'),
        db.from('properties').select('price, status, published').not('id', 'like', noMls),
      ]);

      const stages = tally((stageRows.data ?? []) as Input[], 'stage', STAGES);
      const totalLeads = leads.count ?? 0;
      const prices = (priceRows.data ?? []) as { price: number; status: string; published: boolean }[];
      const portfolio = prices.reduce((sum, p) => sum + Number(p.price ?? 0), 0);
      const activePortfolio = prices
        .filter((p) => p.status === 'Actif' || p.status === 'Sous contrat')
        .reduce((sum, p) => sum + Number(p.price ?? 0), 0);

      return {
        espace: ctx.tenantName,
        agent: ctx.email,
        role: ctx.role,
        date_du_jour: today,
        biens: { total: props.count ?? 0, publies: pub.count ?? 0 },
        leads: { total: totalLeads, par_etape: stages },
        taches: { a_faire: tasksOpen.count ?? 0, en_retard: overdue.count ?? 0 },
        rendez_vous_a_venir: appts.count ?? 0,
        demandes: { total: inqs.count ?? 0, nouvelles: newInqs.count ?? 0 },
        devise: ctx.locale.currency,
        portefeuille: { total: portfolio, actif_et_sous_contrat: activePortfolio },
        taux_de_conversion_pourcent:
          totalLeads > 0 ? Math.round(((stages['Gagné'] ?? 0) / totalLeads) * 1000) / 10 : null,
      };
    }

    case 'search_leads': {
      const limit = limitOf(input);
      const inactiveDays = Number(input.inactive_days);
      const useInactive = Number.isFinite(inactiveDays) && inactiveDays > 0;
      let query = db.from('leads').select('id, name, email, phone, stage, source, notes, assigned_to').order('name');
      const q = safe(input.query);
      if (q) query = query.or(`name.ilike.%${q}%,email.ilike.%${q}%`);
      const stage = str(input.stage);
      if (stage && STAGES.includes(stage)) query = query.eq('stage', stage);
      const source = str(input.source);
      if (source) query = query.eq('source', source);
      query = applyAssignee(query, input, ctx);

      // Filtering on inactivity needs every lead before cutting to `limit`.
      const { data, error } = await query.limit(useInactive ? 200 : limit);
      if (error) return { erreur: error.message };

      type Row = {
        id: string;
        name: string;
        email: string;
        phone: string;
        stage: string;
        source: string;
        notes: string;
        assigned_to: string | null;
      };
      let rows = (data ?? []) as Row[];

      let activity = new Map<string, string>();
      if (useInactive) {
        activity = await lastActivityByLead(ctx);
        const cutoff = new Date(Date.now() - inactiveDays * 86_400_000).toISOString();
        rows = rows.filter((l) => {
          const last = activity.get(l.id);
          return !last || last < cutoff;
        });
        rows = rows.slice(0, limit);
      }

      return {
        nombre: rows.length,
        filtre_inactivite_jours: useInactive ? inactiveDays : null,
        leads: rows.map((l) => ({
          id: l.id,
          nom: l.name,
          email: l.email,
          telephone: l.phone || null,
          etape: l.stage,
          source: l.source || null,
          assigne_a: emailOf(ctx, l.assigned_to),
          notes: l.notes ? l.notes.slice(0, 400) : null,
          derniere_activite: useInactive ? activity.get(l.id) ?? null : undefined,
        })),
      };
    }

    case 'get_lead_details': {
      const id = str(input.lead_id);
      const email = str(input.email).toLowerCase();
      if (!id && !email) return { erreur: 'Fournir lead_id ou email.' };

      let leadQuery = db.from('leads').select('id, name, email, phone, stage, source, notes, assigned_to');
      leadQuery = id ? leadQuery.eq('id', id) : leadQuery.eq('email', email);
      const { data: leadData, error } = await leadQuery.maybeSingle();
      if (error) return { erreur: error.message };
      if (!leadData) return { trouve: false, message: 'Aucun lead ne correspond dans le CRM.' };

      const lead = leadData as {
        id: string;
        name: string;
        email: string;
        phone: string;
        stage: string;
        source: string;
        notes: string;
        assigned_to: string | null;
      };

      const [tasks, appts, inqs] = await Promise.all([
        db.from('tasks').select('id, title, due, done, assigned_to').eq('lead_id', lead.id).order('due'),
        db.from('appointments').select('id, title, starts_at, done').eq('lead_id', lead.id).order('starts_at'),
        db
          .from('inquiries')
          .select('id, kind, message, status, created_at, property_id')
          .eq('lead_id', lead.id)
          .order('created_at', { ascending: false }),
      ]);

      return {
        trouve: true,
        lead: {
          id: lead.id,
          nom: lead.name,
          email: lead.email,
          telephone: lead.phone || null,
          etape: lead.stage,
          source: lead.source || null,
          notes: lead.notes || null,
          assigne_a: emailOf(ctx, lead.assigned_to),
        },
        taches: ((tasks.data ?? []) as Input[]).map((t) => ({
          id: t.id,
          titre: t.title,
          echeance: t.due,
          terminee: t.done,
          assignee_a: emailOf(ctx, (t.assigned_to as string | null) ?? null),
        })),
        rendez_vous: ((appts.data ?? []) as Input[]).map((a) => ({
          id: a.id,
          titre: a.title,
          debut: a.starts_at,
          effectue: a.done,
        })),
        demandes: ((inqs.data ?? []) as Input[]).map((i) => ({
          id: i.id,
          type: i.kind,
          statut: i.status,
          recue_le: i.created_at,
          bien: i.property_id,
          message: i.message,
        })),
      };
    }

    case 'search_properties': {
      const limit = limitOf(input);
      let query = db
        .from('properties')
        .select('id, address, city, status, transaction, price, surface, bedrooms, description, published')
        .not('id', 'like', noMls)
        .order('city');
      const q = safe(input.query);
      if (q) query = query.or(`address.ilike.%${q}%,city.ilike.%${q}%`);
      const city = safe(input.city);
      if (city) query = query.ilike('city', `%${city}%`);
      const status = str(input.status);
      if (status && PROPERTY_STATUSES.includes(status)) query = query.eq('status', status);
      const transaction = str(input.transaction);
      if (transaction === 'Vente' || transaction === 'Location') query = query.eq('transaction', transaction);
      if (typeof input.published === 'boolean') query = query.eq('published', input.published);
      if (Number.isFinite(Number(input.min_price))) query = query.gte('price', Number(input.min_price));
      if (Number.isFinite(Number(input.max_price))) query = query.lte('price', Number(input.max_price));
      if (Number.isFinite(Number(input.min_surface))) query = query.gte('surface', Number(input.min_surface));
      if (Number.isFinite(Number(input.min_bedrooms))) query = query.gte('bedrooms', Number(input.min_bedrooms));

      const { data, error } = await query.limit(limit);
      if (error) return { erreur: error.message };
      const rows = (data ?? []) as Input[];
      return {
        nombre: rows.length,
        biens: rows.map((p) => ({
          id: p.id,
          adresse: p.address,
          ville: p.city,
          statut: p.status,
          transaction: p.transaction,
          prix: p.price,
          devise: ctx.locale.currency,
          surface: p.surface,
          unite_surface: ctx.locale.unit,
          chambres: p.bedrooms,
          publie: p.published,
          a_une_description: Boolean(str(p.description)),
        })),
      };
    }

    case 'get_property_details': {
      const id = str(input.property_id);
      if (!id) return { erreur: 'property_id requis.' };
      const { data, error } = await db
        .from('properties')
        .select('id, address, city, status, transaction, price, surface, bedrooms, description, published')
        .not('id', 'like', noMls)
        .eq('id', id)
        .maybeSingle();
      if (error) return { erreur: error.message };
      if (!data) return { trouve: false, message: 'Aucun bien ne correspond dans le CRM.' };
      const p = data as Input;
      const { data: inqs } = await db
        .from('inquiries')
        .select('id, kind, status, message, created_at')
        .eq('property_id', id)
        .order('created_at', { ascending: false })
        .limit(20);
      return {
        trouve: true,
        bien: {
          id: p.id,
          adresse: p.address,
          ville: p.city,
          statut: p.status,
          transaction: p.transaction,
          prix: p.price,
          devise: ctx.locale.currency,
          surface: p.surface,
          unite_surface: ctx.locale.unit,
          chambres: p.bedrooms,
          description: p.description || null,
          publie: p.published,
        },
        champs_absents_du_crm:
          'Toute caractéristique non listée ci-dessus (étage, DPE, équipements, proximités, exposition, année de construction) est absente de la fiche : ne pas l’inventer.',
        demandes: ((inqs ?? []) as Input[]).map((i) => ({
          type: i.kind,
          statut: i.status,
          recue_le: i.created_at,
          message: i.message,
        })),
      };
    }

    case 'get_tasks': {
      const limit = limitOf(input);
      const status = str(input.status) || 'open';
      let query = db
        .from('tasks')
        .select('id, title, due, done, lead_id, assigned_to')
        .order('due', { ascending: true, nullsFirst: false });
      if (status === 'open') query = query.eq('done', false);
      else if (status === 'done') query = query.eq('done', true);
      const dueBefore = str(input.due_before);
      if (ISO_DATE.test(dueBefore)) query = query.lte('due', dueBefore);
      const dueAfter = str(input.due_after);
      if (ISO_DATE.test(dueAfter)) query = query.gte('due', dueAfter);
      const leadId = str(input.lead_id);
      if (leadId) query = query.eq('lead_id', leadId);
      query = applyAssignee(query, input, ctx);

      const { data, error } = await query.limit(limit);
      if (error) return { erreur: error.message };
      const rows = (data ?? []) as Input[];
      const names = await leadNames(ctx, rows);
      const today = new Date().toISOString().slice(0, 10);

      return {
        nombre: rows.length,
        taches: rows.map((t) => ({
          id: t.id,
          titre: t.title,
          echeance: t.due,
          en_retard: Boolean(t.due && !t.done && String(t.due) < today),
          terminee: t.done,
          lead_id: t.lead_id,
          lead: t.lead_id ? names.get(String(t.lead_id)) ?? null : null,
          assignee_a: emailOf(ctx, (t.assigned_to as string | null) ?? null),
        })),
      };
    }

    case 'get_calendar_events': {
      const limit = limitOf(input);
      const status = str(input.status) || 'any';
      let query = db.from('appointments').select('id, title, starts_at, done, lead_id').order('starts_at');
      const toIsoBound = (value: string, endOfDay: boolean) => {
        if (ISO_DATE.test(value)) return new Date(`${value}T${endOfDay ? '23:59:59' : '00:00:00'}`).toISOString();
        const d = new Date(value);
        return Number.isNaN(d.getTime()) ? null : d.toISOString();
      };
      const from = str(input.from);
      const to = str(input.to);
      const fromIso = from ? toIsoBound(from, false) : null;
      const toIso = to ? toIsoBound(to, true) : null;
      if (fromIso) query = query.gte('starts_at', fromIso);
      if (toIso) query = query.lte('starts_at', toIso);
      if (!fromIso && !toIso) query = query.gte('starts_at', new Date().toISOString());
      if (status === 'open') query = query.eq('done', false);
      else if (status === 'done') query = query.eq('done', true);
      const leadId = str(input.lead_id);
      if (leadId) query = query.eq('lead_id', leadId);

      const { data, error } = await query.limit(limit);
      if (error) return { erreur: error.message };
      const rows = (data ?? []) as Input[];
      const names = await leadNames(ctx, rows);

      return {
        nombre: rows.length,
        periode: { de: fromIso ?? 'maintenant', a: toIso ?? 'sans limite' },
        rendez_vous: rows.map((a) => ({
          id: a.id,
          titre: a.title,
          debut: a.starts_at,
          effectue: a.done,
          lead_id: a.lead_id,
          lead: a.lead_id ? names.get(String(a.lead_id)) ?? null : null,
        })),
      };
    }

    case 'get_inquiries': {
      const limit = limitOf(input);
      let query = db
        .from('inquiries')
        .select('id, kind, status, message, created_at, lead_id, property_id')
        .order('created_at', { ascending: false });
      const status = str(input.status);
      if (status && INQUIRY_STATUSES.includes(status)) query = query.eq('status', status);
      const kind = str(input.kind);
      if (kind && KINDS.includes(kind)) query = query.eq('kind', kind);
      const leadId = str(input.lead_id);
      if (leadId) query = query.eq('lead_id', leadId);

      const { data, error } = await query.limit(limit);
      if (error) return { erreur: error.message };
      const rows = (data ?? []) as Input[];
      const names = await leadNames(ctx, rows);

      return {
        nombre: rows.length,
        demandes: rows.map((i) => ({
          id: i.id,
          type: i.kind,
          statut: i.status,
          recue_le: i.created_at,
          lead_id: i.lead_id,
          lead: i.lead_id ? names.get(String(i.lead_id)) ?? null : null,
          bien: i.property_id,
          message: i.message,
        })),
      };
    }

    case 'get_reports': {
      const weeksInput = Number(input.weeks);
      const weeks = Number.isFinite(weeksInput) && weeksInput > 0 ? Math.min(Math.trunc(weeksInput), 26) : 8;
      const [leadRows, propRows, inqRows] = await Promise.all([
        db.from('leads').select('stage, source'),
        db.from('properties').select('status, price, published').not('id', 'like', noMls),
        db.from('inquiries').select('created_at, status, kind'),
      ]);
      const leads = (leadRows.data ?? []) as Input[];
      const props = (propRows.data ?? []) as Input[];
      const inqs = (inqRows.data ?? []) as Input[];

      const sources: Record<string, number> = {};
      for (const l of leads) {
        const key = str(l.source) || 'Non renseignée';
        sources[key] = (sources[key] ?? 0) + 1;
      }

      const valueByStatus: Record<string, number> = {};
      for (const p of props) {
        const key = String(p.status ?? '');
        valueByStatus[key] = (valueByStatus[key] ?? 0) + Number(p.price ?? 0);
      }

      const thisWeek = startOfWeek(new Date());
      const buckets = Array.from({ length: weeks }, (_, i) => {
        const start = new Date(thisWeek);
        start.setDate(start.getDate() - (weeks - 1 - i) * 7);
        return { semaine_du: start.toISOString().slice(0, 10), demandes: 0 };
      });
      for (const i of inqs) {
        const key = startOfWeek(new Date(String(i.created_at))).toISOString().slice(0, 10);
        const bucket = buckets.find((b) => b.semaine_du === key);
        if (bucket) bucket.demandes += 1;
      }

      const byStage = tally(leads, 'stage', STAGES);
      return {
        leads_par_etape: byStage,
        leads_par_canal: sources,
        biens_par_statut: tally(props, 'status', PROPERTY_STATUSES),
        devise: ctx.locale.currency,
        valeur_portefeuille_par_statut: valueByStatus,
        demandes_par_statut: tally(inqs, 'status', INQUIRY_STATUSES),
        demandes_par_type: tally(inqs, 'kind', KINDS),
        demandes_par_semaine: buckets,
        taux_de_conversion_pourcent:
          leads.length > 0 ? Math.round(((byStage['Gagné'] ?? 0) / leads.length) * 1000) / 10 : null,
        note: 'Ces agrégats portent sur tout l’espace de travail visible par l’agent connecté.',
      };
    }

    case 'get_team_members':
      return {
        espace: ctx.tenantName,
        plan: ctx.plan,
        membres: ctx.members.map((m) => ({ email: m.email, role: m.role, est_moi: m.user_id === ctx.userId })),
      };

    default:
      return { erreur: `Outil inconnu : ${name}` };
  }
}

// ---------------------------------------------------------------------------
// Write-tool execution (only from /api/assistant/confirm)
// ---------------------------------------------------------------------------

export type ActionResult = { ok: true; message: string; revalidate: string[] } | { ok: false; message: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Resolve an assignee from 'me', a member's email, or nothing. */
function resolveAssignee(input: Input, ctx: AgentContext): { value: string | null } | { error: string } {
  const raw = str(input.assignee_email);
  if (!raw) return { value: null };
  if (raw === 'me') return { value: ctx.userId };
  const member = ctx.members.find((m) => m.email.toLowerCase() === raw.toLowerCase());
  if (!member) return { error: `Aucun membre de l’espace avec l’email ${raw}.` };
  return { value: member.user_id };
}

/** Append a timestamped entry to a lead's notes, preserving what is there. */
async function appendNote(leadId: string, entry: string, ctx: AgentContext): Promise<ActionResult> {
  const { data, error } = await ctx.supabase.from('leads').select('id, name, notes').eq('id', leadId).maybeSingle();
  if (error) return { ok: false, message: error.message };
  if (!data) return { ok: false, message: 'Lead introuvable dans cet espace.' };
  const lead = data as { id: string; name: string; notes: string };
  const stamp = new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  const line = `[${stamp} · assistant IA · ${ctx.email}] ${entry}`;
  const notes = lead.notes ? `${lead.notes}\n\n${line}` : line;
  const { error: updateError } = await ctx.supabase.from('leads').update({ notes }).eq('id', leadId);
  if (updateError) return { ok: false, message: updateError.message };
  return { ok: true, message: `Note ajoutée à la fiche de ${lead.name}.`, revalidate: ['/leads', `/leads/${leadId}`] };
}

/**
 * Execute a confirmed write action. Reached only after the agent confirms in
 * the UI. A viewer is refused here, before any query, and RLS refuses the write
 * again at the database level.
 */
export async function executeAction(name: string, rawInput: unknown, ctx: AgentContext): Promise<ActionResult> {
  if (!isWriteTool(name)) return { ok: false, message: `Action inconnue : ${name}` };
  if (!ctx.canEdit) {
    return {
      ok: false,
      message: 'Votre rôle (lecteur) ne permet pas de modifier les données de cet espace. Action non exécutée.',
    };
  }

  const input = (rawInput ?? {}) as Input;
  const db = ctx.supabase;

  switch (name) {
    case 'create_lead': {
      const leadName = str(input.name);
      const email = str(input.email).toLowerCase();
      if (!leadName) return { ok: false, message: 'Le nom est requis.' };
      if (!EMAIL_RE.test(email)) return { ok: false, message: 'Email invalide.' };
      const stage = str(input.stage) || 'Nouveau';
      if (!STAGES.includes(stage)) return { ok: false, message: 'Étape invalide.' };
      const assignee = resolveAssignee(input, ctx);
      if ('error' in assignee) return { ok: false, message: assignee.error };

      const { error } = await db.from('leads').insert({
        tenant_id: ctx.tenantId,
        name: leadName,
        email,
        phone: str(input.phone),
        stage,
        source: str(input.source),
        notes: str(input.notes),
        assigned_to: assignee.value,
      });
      if (error) {
        if (error.code === '23505' || error.code === '23514')
          return { ok: false, message: 'Un lead avec cet email existe déjà.' };
        return { ok: false, message: error.message };
      }
      return { ok: true, message: `Lead « ${leadName} » créé.`, revalidate: ['/leads'] };
    }

    case 'update_lead_status': {
      const leadId = str(input.lead_id);
      const stage = str(input.stage);
      if (!leadId) return { ok: false, message: 'lead_id requis.' };
      if (!STAGES.includes(stage)) return { ok: false, message: 'Étape invalide.' };
      const { data: existing } = await db.from('leads').select('id, name, stage').eq('id', leadId).maybeSingle();
      if (!existing) return { ok: false, message: 'Lead introuvable dans cet espace.' };
      const lead = existing as { name: string; stage: string };
      const { error } = await db.from('leads').update({ stage }).eq('id', leadId);
      if (error) return { ok: false, message: error.message };
      return {
        ok: true,
        message: `${lead.name} : étape ${lead.stage} → ${stage}.`,
        revalidate: ['/leads', `/leads/${leadId}`],
      };
    }

    case 'create_task': {
      const title = str(input.title);
      if (!title) return { ok: false, message: 'Le titre est requis.' };
      const due = str(input.due);
      if (due && !ISO_DATE.test(due)) return { ok: false, message: 'Échéance invalide (AAAA-MM-JJ attendu).' };
      const assignee = resolveAssignee(input, ctx);
      if ('error' in assignee) return { ok: false, message: assignee.error };
      const leadId = str(input.lead_id);

      const { error } = await db.from('tasks').insert({
        tenant_id: ctx.tenantId,
        title,
        due: due || null,
        lead_id: leadId || null,
        assigned_to: assignee.value,
      });
      if (error) return { ok: false, message: error.message };
      return {
        ok: true,
        message: `Tâche « ${title} » créée${due ? ` pour le ${due}` : ''}.`,
        revalidate: leadId ? ['/tasks', `/leads/${leadId}`] : ['/tasks'],
      };
    }

    case 'create_appointment': {
      const title = str(input.title);
      const startsAtRaw = str(input.starts_at);
      if (!title) return { ok: false, message: 'Le titre est requis.' };
      const startsAt = new Date(startsAtRaw);
      if (!startsAtRaw || Number.isNaN(startsAt.getTime())) return { ok: false, message: 'Date et heure invalides.' };
      const leadId = str(input.lead_id);

      const { error } = await db.from('appointments').insert({
        tenant_id: ctx.tenantId,
        title,
        starts_at: startsAt.toISOString(),
        lead_id: leadId || null,
      });
      if (error) return { ok: false, message: error.message };
      return {
        ok: true,
        message: `Rendez-vous « ${title} » créé le ${startsAt.toLocaleString('fr-FR', {
          dateStyle: 'short',
          timeStyle: 'short',
        })}.`,
        revalidate: leadId ? ['/appointments', `/leads/${leadId}`] : ['/appointments'],
      };
    }

    case 'create_note': {
      const leadId = str(input.lead_id);
      const text = str(input.text);
      if (!leadId) return { ok: false, message: 'lead_id requis.' };
      if (!text) return { ok: false, message: 'Le texte de la note est requis.' };
      return appendNote(leadId, text, ctx);
    }

    case 'create_draft_email': {
      const leadId = str(input.lead_id);
      const subject = str(input.subject);
      const body = str(input.body);
      if (!leadId) return { ok: false, message: 'lead_id requis.' };
      if (!subject || !body) return { ok: false, message: 'Objet et corps du message requis.' };
      const result = await appendNote(leadId, `[Brouillon email] Objet : ${subject}\n${body}`, ctx);
      if (!result.ok) return result;
      return {
        ...result,
        message: `${result.message} Aucun email n’a été envoyé : Haven n’envoie pas d’email, copiez le brouillon dans votre messagerie.`,
      };
    }

    case 'link_lead_to_property': {
      const leadId = str(input.lead_id);
      const propertyId = str(input.property_id);
      if (!leadId || !propertyId) return { ok: false, message: 'lead_id et property_id requis.' };
      const { data } = await db.from('properties').select('id, address, city').not('id', 'like', hiddenIds(ctx)).eq('id', propertyId).maybeSingle();
      if (!data) return { ok: false, message: 'Bien introuvable dans cet espace.' };
      const property = data as { address: string; city: string };
      return appendNote(leadId, `[Bien associé] ${property.address}, ${property.city} (${propertyId})`, ctx);
    }

    case 'update_contact': {
      const leadId = str(input.lead_id);
      if (!leadId) return { ok: false, message: 'lead_id requis.' };
      const changes: Record<string, string> = {};
      if ('name' in input && str(input.name)) changes.name = str(input.name);
      if ('email' in input && str(input.email)) {
        const email = str(input.email).toLowerCase();
        if (!EMAIL_RE.test(email)) return { ok: false, message: 'Email invalide.' };
        changes.email = email;
      }
      if ('phone' in input) changes.phone = str(input.phone);
      if ('source' in input) changes.source = str(input.source);
      if (Object.keys(changes).length === 0) return { ok: false, message: 'Aucun champ à modifier.' };

      const { data: existing } = await db.from('leads').select('id, name').eq('id', leadId).maybeSingle();
      if (!existing) return { ok: false, message: 'Contact introuvable dans cet espace.' };
      const { error } = await db.from('leads').update(changes).eq('id', leadId);
      if (error) {
        if (error.code === '23505') return { ok: false, message: 'Un contact avec cet email existe déjà.' };
        return { ok: false, message: error.message };
      }
      return {
        ok: true,
        message: `Contact « ${(existing as { name: string }).name} » mis à jour (${Object.keys(changes).join(', ')}).`,
        revalidate: ['/leads', `/leads/${leadId}`],
      };
    }

    case 'update_agent_jurisdiction': {
      const fields = ['country', 'region', 'city', 'county', 'activity_zone', 'currency', 'language', 'tax_system', 'local_rules', 'licenses'];
      const changes: Record<string, string> = {};
      for (const f of fields) if (f in input) changes[f] = str(input[f]);
      if (Object.keys(changes).length === 0) return { ok: false, message: 'Aucun champ de localisation à modifier.' };

      if (changes.currency) {
        const country = changes.country ?? ctx.jurisdiction?.country ?? '';
        const currency = cleanCurrency(changes.currency, country);
        if (currency.error) return { ok: false, message: currency.error };
        changes.currency = currency.code;
      }

      // The profile is the agent's own (RLS self-only); upsert on user_id.
      const { error } = await db
        .from('agent_profiles')
        .upsert({ user_id: ctx.userId, ...changes, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) return { ok: false, message: currencyError(error.message) };
      return {
        ok: true,
        message: `Localisation professionnelle mise à jour (${Object.keys(changes).join(', ')}).`,
        revalidate: ['/account'],
      };
    }

    default:
      return { ok: false, message: `Action inconnue : ${name}` };
  }
}

/** One-line, human-readable summary of a proposed action, for the confirm card. */
export function describeAction(name: string, rawInput: unknown): string {
  const input = (rawInput ?? {}) as Input;
  switch (name) {
    case 'create_lead':
      return `Créer le lead « ${str(input.name)} » (${str(input.email)})${
        input.stage ? ` à l’étape ${str(input.stage)}` : ''
      }`;
    case 'update_lead_status':
      return `Changer l’étape du lead vers « ${str(input.stage)} »`;
    case 'create_task':
      return `Créer la tâche « ${str(input.title)} »${input.due ? ` pour le ${str(input.due)}` : ''}`;
    case 'create_appointment':
      return `Créer le rendez-vous « ${str(input.title)} » le ${str(input.starts_at)}`;
    case 'create_note':
      return `Ajouter une note au lead : ${str(input.text).slice(0, 120)}`;
    case 'create_draft_email':
      return `Enregistrer un brouillon d’email « ${str(input.subject)} » dans les notes du lead (aucun envoi)`;
    case 'link_lead_to_property':
      return `Associer le lead au bien ${str(input.property_id)}`;
    case 'update_contact': {
      const fields = ['name', 'email', 'phone', 'source'].filter((f) => f in input);
      return `Modifier le contact (${fields.join(', ') || 'aucun champ'})`;
    }
    case 'update_agent_jurisdiction': {
      const parts = ['country', 'region', 'city', 'county', 'activity_zone', 'currency']
        .filter((f) => f in input)
        .map((f) => str(input[f]))
        .filter(Boolean);
      return `Mettre à jour votre localisation professionnelle${parts.length ? ` : ${parts.join(', ')}` : ''}`;
    }
    default:
      return name;
  }
}
