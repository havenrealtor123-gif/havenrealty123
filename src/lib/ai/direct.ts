import type { AgentContext } from './context';
import { runReadTool } from './tools';
import { money } from '../ui/format';

/**
 * Deterministic, token-free answers.
 *
 * Factual and statistical questions ("combien de leads", "biens publiés",
 * "rendez-vous cette semaine", "leads inactifs depuis 7 jours") are answered
 * here, straight from Supabase through the existing read-tool functions — no
 * Claude call, no tokens. Only language tasks (writing, summaries, analysis,
 * translation) and anything this layer can't confidently classify fall through
 * to the model.
 *
 * It is intentionally conservative: when in doubt it returns `null` so the LLM
 * handles the request. The data always comes from real queries scoped by RLS,
 * so this path can no more invent a figure than the LLM path can.
 */

export type DirectResult = { markdown: string; sources: string[] };

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Keywords that mean "this needs natural-language work" → always the model. */
const DEFER = [
  'redige',
  'redaction',
  'ecris',
  'ecrire',
  'genere',
  'generer',
  'propose',
  'proposer',
  'prepare',
  'preparer',
  'email',
  'e-mail',
  'mail',
  'courriel',
  'sms',
  'whatsapp',
  'newsletter',
  'publication',
  'instagram',
  'facebook',
  'linkedin',
  'description',
  'resume',
  'resumer',
  'synthese',
  'synthetise',
  'analyse',
  'analys',
  'traduis',
  'traduct',
  'traduire',
  'reformul',
  'corrige',
  'correction',
  'orthographe',
  'recommand',
  'conseil',
  'variante',
  // Create / modify verbs: these build an action the model proposes for
  // confirmation, so they must reach Claude, never the read-only direct path.
  'cree',
  'creer',
  'ajoute',
  'ajouter',
  'modifie',
  'modifier',
  'supprime',
  'supprimer',
  'planifie',
  'planifier',
  'associe',
  'associer',
  'deplace',
  'deplacer',
  'enregistre',
  'enregistrer',
  'mets a jour',
  'met a jour',
  'mettre a jour',
  'change le statut',
  'changer le statut',
  'passe le lead',
  'passe ce lead',
];

const dateFr = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—');
const dateTimeFr = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

/** Render a Markdown table; empty rows produce a short "nothing found" line. */
function table(headers: string[], rows: string[][], emptyLine: string): string {
  if (rows.length === 0) return emptyLine;
  const esc = (c: string) => String(c ?? '').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
  const head = `| ${headers.join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((r) => `| ${r.map(esc).join(' | ')} |`).join('\n');
  return `${head}\n${sep}\n${body}`;
}

/** Monday 00:00 of the week containing `d`, local time. */
function startOfWeek(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
const ymd = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

// --- Lightweight parsers ----------------------------------------------------

function parseCity(original: string): string | null {
  const m = original.match(/(?:à|a|dans|sur|vers)\s+([A-ZÀ-Ý][\p{L}'’-]+(?:\s+[A-ZÀ-Ý][\p{L}'’-]+)?)/u);
  return m ? m[1].trim() : null;
}

function parseAmount(fragment: string | undefined): number | null {
  if (!fragment) return null;
  const m = fragment.match(/([0-9][0-9\s.]*)\s*(k|000)?/);
  if (!m) return null;
  const digits = m[1].replace(/[^\d]/g, '');
  if (!digits) return null;
  let value = Number.parseInt(digits, 10);
  if (m[2] === 'k') value *= 1000;
  return Number.isFinite(value) ? value : null;
}

const STAGE_WORDS: [RegExp, string][] = [
  [/nouveau|nouvelle/, 'Nouveau'],
  [/contacte/, 'Contacté'],
  [/qualifie/, 'Qualifié'],
  [/visite/, 'Visite'],
  [/negocia/, 'Négociation'],
  [/gagne/, 'Gagné'],
  [/perdu/, 'Perdu'],
];

// ---------------------------------------------------------------------------

/**
 * Try to answer `message` without the model. Returns `null` to defer to Claude.
 * `hasAttachments` forces deferral: an attached lead/property means the agent
 * wants record-specific work (summary, email, analysis), which is the model's.
 */
export async function tryDirectAnswer(
  message: string,
  ctx: AgentContext,
  hasAttachments: boolean,
): Promise<DirectResult | null> {
  if (hasAttachments) return null;
  const original = message.trim();
  const n = normalize(original);
  if (n === '') return null;
  if (DEFER.some((k) => n.includes(k))) return null;

  const isCount = /\bcombien\b/.test(n) || n.includes('nombre de') || n.includes('nombre d');
  const mentions = {
    lead: /\blead|prospect|contact/.test(n),
    property: /propriete|proprietes|bien|biens|annonce|appartement|maison|logement/.test(n),
    task: /tache|taches/.test(n),
    appt: /rendez-vous|rendez vous|rdv|agenda|calendrier/.test(n),
    inquiry: /demande/.test(n),
  };

  // 1. Dashboard / key figures (not "analyse", already deferred).
  if (/statistiques?|chiffres cles|tableau de bord|vue d'ensemble|mes stats/.test(n)) {
    return renderDashboard(ctx);
  }

  // 2. Conversion rate / performance figures.
  if (n.includes('taux de conversion') || (n.includes('conversion') && mentions.lead === false)) {
    return renderConversion(ctx);
  }

  // 3. Portfolio value.
  if (n.includes('portefeuille') || (n.includes('valeur') && mentions.property)) {
    return renderPortfolio(ctx);
  }

  // 4. Acquisition channels.
  if ((n.includes('canal') || n.includes('canaux') || n.includes('source')) && (n.includes('acqui') || n.includes('meilleur') || mentions.lead)) {
    return renderChannels(ctx);
  }

  // 5. Inactive leads / which leads to follow up.
  if (n.includes('inactif') || (/relan/.test(n) && (n.includes('depuis') || n.includes('jour') || n.includes('pas')))) {
    const days = Number.parseInt(n.match(/(\d+)\s*jour/)?.[1] ?? '7', 10) || 7;
    return renderInactiveLeads(ctx, days);
  }

  // 6. Appointments.
  if (mentions.appt) {
    let from: string | undefined;
    let to: string | undefined;
    let label = 'à venir';
    if (n.includes('cette semaine') || n.includes('semaine')) {
      const start = startOfWeek(new Date());
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      from = ymd(start);
      to = ymd(end);
      label = 'cette semaine';
    } else if (n.includes('aujourd')) {
      from = to = ymd(new Date());
      label = "aujourd'hui";
    } else if (n.includes('demain')) {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      from = to = ymd(d);
      label = 'demain';
    }
    return renderAppointments(ctx, { from, to }, label, isCount);
  }

  // 7. Tasks.
  if (mentions.task) {
    const today = ymd(new Date());
    let status: 'open' | 'done' | 'any' = 'open';
    let due_before: string | undefined;
    let label = 'à faire';
    if (n.includes('retard')) {
      due_before = today;
      label = 'en retard';
    } else if (n.includes('terminee') || n.includes('faites') || n.includes('finies')) {
      status = 'done';
      label = 'terminées';
    } else if (n.includes('aujourd')) {
      due_before = today;
      label = "pour aujourd'hui";
    }
    return renderTasks(ctx, { status, due_before }, label, isCount);
  }

  // 8. Inquiries.
  if (mentions.inquiry) {
    const status = n.includes('nouvelle') || n.includes('nouveau') ? 'Nouvelle' : undefined;
    return renderInquiries(ctx, status, isCount);
  }

  const listWords = /\b(mes|tous|toutes|liste|lister|quels|quelles|quel|quelle|montre|affiche|disponible|publie)\b/.test(n);

  // 9. Properties — only list/count/filter requests; "parle-moi du bien X"
  // (record-specific) is left to Claude via get_property_details.
  if (mentions.property) {
    const input: Record<string, unknown> = {};
    if (n.includes('publie')) input.published = true;
    if (n.includes('disponible') || n.includes('en vente actif')) input.status = 'Actif';
    if (n.includes('location') || n.includes('louer') || n.includes('a louer')) input.transaction = 'Location';
    else if (n.includes('vente') || n.includes('vendre') || n.includes('achat') || n.includes('acheter')) input.transaction = 'Vente';
    const city = parseCity(original);
    if (city) input.city = city;
    const maxPrice = parseAmount(n.match(/(?:moins de|moins|sous|max(?:imum)?|budget(?: de)?|inferieur a?|<|-\s*de)\s*([0-9][0-9\s.]*\s*k?)/)?.[1]);
    if (maxPrice) input.max_price = maxPrice;
    const minPrice = parseAmount(n.match(/(?:plus de|a partir de|superieur a?|>|min(?:imum)?)\s*([0-9][0-9\s.]*\s*k?)/)?.[1]);
    if (minPrice) input.min_price = minPrice;
    const beds = n.match(/(\d+)\s*(?:chambre|piece|pi[eè]ce)/)?.[1];
    if (beds) input.min_bedrooms = Number.parseInt(beds, 10);
    const hasFilter =
      'published' in input ||
      'status' in input ||
      'transaction' in input ||
      'city' in input ||
      'max_price' in input ||
      'min_price' in input ||
      'min_bedrooms' in input;
    if (!isCount && !hasFilter && !listWords) return null;
    input.limit = 50;
    return renderProperties(ctx, input, isCount);
  }

  // 10. Leads / contacts — same guard: only list/count/filter requests.
  if (mentions.lead) {
    const input: Record<string, unknown> = { limit: 50 };
    for (const [re, stage] of STAGE_WORDS) if (re.test(n)) input.stage = stage;
    if (n.includes('non assigne') || n.includes('sans agent')) input.assignee = 'unassigned';
    else if (n.includes('mes ') || n.includes('a moi') || n.includes('qui me sont')) input.assignee = 'me';
    if (!isCount && !input.stage && !input.assignee && !listWords) return null;
    const temporal = /ce mois|cette semaine|aujourd|ce trimestre|cette annee|recemment|recent/.test(n);
    return renderLeads(ctx, input, isCount, temporal);
  }

  return null;
}

// --- Renderers (each reuses the tested read-tool queries) -------------------

const SRC: Record<string, string> = {
  get_dashboard_statistics: 'statistiques du dashboard',
  get_reports: 'rapports agrégés',
  search_leads: 'recherche de leads',
  search_properties: 'recherche de biens',
  get_tasks: 'tâches',
  get_calendar_events: 'calendrier',
  get_inquiries: 'demandes',
};

async function renderDashboard(ctx: AgentContext): Promise<DirectResult> {
  const d = (await runReadTool('get_dashboard_statistics', {}, ctx)) as {
    biens: { total: number; publies: number };
    leads: { total: number; par_etape: Record<string, number> };
    taches: { a_faire: number; en_retard: number };
    rendez_vous_a_venir: number;
    demandes: { total: number; nouvelles: number };
    portefeuille: { total: number; actif_et_sous_contrat: number };
    taux_de_conversion_pourcent: number | null;
  };
  const rows: string[][] = [
    ['Biens', `${d.biens.total}`, `${d.biens.publies} publié(s)`],
    ['Leads', `${d.leads.total}`, ''],
    ['Tâches à faire', `${d.taches.a_faire}`, `${d.taches.en_retard} en retard`],
    ['RDV à venir', `${d.rendez_vous_a_venir}`, ''],
    ['Demandes', `${d.demandes.total}`, `${d.demandes.nouvelles} nouvelle(s)`],
    ['Portefeuille', money(d.portefeuille.total, ctx.locale.currency), `${money(d.portefeuille.actif_et_sous_contrat, ctx.locale.currency)} actif/sous contrat`],
    ['Taux de conversion', d.taux_de_conversion_pourcent != null ? `${d.taux_de_conversion_pourcent} %` : '—', ''],
  ];
  const stages = Object.entries(d.leads.par_etape).filter(([, v]) => v > 0);
  const stageTable = table(
    ['Étape', 'Leads'],
    stages.map(([k, v]) => [k, String(v)]),
    'Aucun lead.',
  );
  return {
    markdown: `**Vue d’ensemble de ${'votre espace'}**\n\n${table(['Indicateur', 'Valeur', 'Détail'], rows, '')}\n\n**Leads par étape**\n\n${stageTable}`,
    sources: [SRC.get_dashboard_statistics],
  };
}

async function renderConversion(ctx: AgentContext): Promise<DirectResult> {
  const r = (await runReadTool('get_reports', {}, ctx)) as {
    leads_par_etape: Record<string, number>;
    taux_de_conversion_pourcent: number | null;
  };
  const won = r.leads_par_etape['Gagné'] ?? 0;
  const lost = r.leads_par_etape['Perdu'] ?? 0;
  const total = Object.values(r.leads_par_etape).reduce((a, b) => a + b, 0);
  return {
    markdown:
      r.taux_de_conversion_pourcent == null
        ? 'Aucun lead pour calculer un taux de conversion.'
        : `**Taux de conversion : ${r.taux_de_conversion_pourcent} %**\n\n${won} lead(s) gagné(s) sur ${total} au total (${lost} perdu(s)).`,
    sources: [SRC.get_reports],
  };
}

async function renderPortfolio(ctx: AgentContext): Promise<DirectResult> {
  const r = (await runReadTool('get_reports', {}, ctx)) as {
    valeur_portefeuille_par_statut: Record<string, number>;
  };
  const entries = Object.entries(r.valeur_portefeuille_par_statut).filter(([, v]) => v > 0);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  return {
    markdown: `**Valeur du portefeuille : ${money(total, ctx.locale.currency)}**\n\n${table(
      ['Statut', 'Valeur'],
      entries.map(([k, v]) => [k, money(v, ctx.locale.currency)]),
      'Aucun bien.',
    )}`,
    sources: [SRC.get_reports],
  };
}

async function renderChannels(ctx: AgentContext): Promise<DirectResult> {
  const r = (await runReadTool('get_reports', {}, ctx)) as { leads_par_canal: Record<string, number> };
  const entries = Object.entries(r.leads_par_canal).sort((a, b) => b[1] - a[1]);
  return {
    markdown: `**Leads par canal d’acquisition**\n\n${table(
      ['Canal', 'Leads'],
      entries.map(([k, v]) => [k, String(v)]),
      'Aucun lead.',
    )}`,
    sources: [SRC.get_reports],
  };
}

type LeadRow = {
  nom: string;
  etape: string;
  email: string;
  telephone: string | null;
  assigne_a: string | null;
  derniere_activite?: string | null;
};

async function renderInactiveLeads(ctx: AgentContext, days: number): Promise<DirectResult> {
  const r = (await runReadTool('search_leads', { inactive_days: days, limit: 50 }, ctx)) as {
    nombre: number;
    leads: LeadRow[];
  };
  const rows = r.leads.map((l) => [l.nom, l.etape, l.email, dateFr(l.derniere_activite ?? null)]);
  return {
    markdown: `**${r.nombre} lead(s) sans activité depuis plus de ${days} jours**\n\n${table(
      ['Nom', 'Étape', 'Email', 'Dernière activité'],
      rows,
      'Aucun lead inactif : tous ont une activité récente.',
    )}`,
    sources: [SRC.search_leads],
  };
}

async function renderLeads(
  ctx: AgentContext,
  input: Record<string, unknown>,
  isCount: boolean,
  temporal: boolean,
): Promise<DirectResult> {
  const note = temporal
    ? '\n\n_Note : la date de création d’un lead n’est pas enregistrée dans Haven, le total ci-dessous couvre donc tous les leads correspondants, sans filtre de période._'
    : '';
  if (isCount && !input.stage && !input.assignee) {
    const d = (await runReadTool('get_dashboard_statistics', {}, ctx)) as {
      leads: { total: number; par_etape: Record<string, number> };
    };
    const stages = Object.entries(d.leads.par_etape).filter(([, v]) => v > 0);
    return {
      markdown: `**${d.leads.total} lead(s) au total.**\n\n${table(
        ['Étape', 'Leads'],
        stages.map(([k, v]) => [k, String(v)]),
        '',
      )}${note}`,
      sources: [SRC.get_dashboard_statistics],
    };
  }
  const r = (await runReadTool('search_leads', input, ctx)) as { nombre: number; leads: LeadRow[] };
  const rows = r.leads.map((l) => [l.nom, l.etape, l.email, l.telephone ?? '—', l.assigne_a ?? '—']);
  return {
    markdown: `**${r.nombre} lead(s) trouvé(s).**\n\n${table(
      ['Nom', 'Étape', 'Email', 'Téléphone', 'Assigné à'],
      rows,
      'Aucun lead ne correspond.',
    )}${note}`,
    sources: [SRC.search_leads],
  };
}

type PropRow = {
  adresse: string;
  ville: string;
  statut: string;
  transaction: string;
  prix: number;
  surface: number | null;
  chambres: number | null;
  publie: boolean;
};

async function renderProperties(ctx: AgentContext, input: Record<string, unknown>, isCount: boolean): Promise<DirectResult> {
  const r = (await runReadTool('search_properties', input, ctx)) as { nombre: number; biens: PropRow[] };
  const rows = r.biens.map((p) => [
    p.adresse,
    p.ville,
    money(p.prix, ctx.locale.currency),
    p.surface != null ? `${p.surface} ${ctx.locale.unit}` : '—',
    p.chambres != null ? String(p.chambres) : '—',
    p.statut,
    p.publie ? 'oui' : 'non',
  ]);
  const criteria: string[] = [];
  if (input.city) criteria.push(`à ${String(input.city)}`);
  if (input.max_price) criteria.push(`≤ ${money(Number(input.max_price), ctx.locale.currency)}`);
  if (input.min_price) criteria.push(`≥ ${money(Number(input.min_price), ctx.locale.currency)}`);
  if (input.transaction) criteria.push(String(input.transaction).toLowerCase());
  if (input.status === 'Actif') criteria.push('disponibles');
  if (input.published) criteria.push('publiés');
  if (input.min_bedrooms) criteria.push(`${input.min_bedrooms}+ chambres`);
  const suffix = criteria.length ? ` (${criteria.join(', ')})` : '';
  const header = `**${r.nombre} bien(s)${suffix}.**`;
  if (isCount) return { markdown: header, sources: [SRC.search_properties] };
  return {
    markdown: `${header}\n\n${table(
      ['Adresse', 'Ville', 'Prix', 'Surface', 'Ch.', 'Statut', 'Publié'],
      rows,
      'Aucun bien ne correspond.',
    )}`,
    sources: [SRC.search_properties],
  };
}

type TaskRow = { titre: string; echeance: string | null; en_retard: boolean; terminee: boolean; lead: string | null };

async function renderTasks(
  ctx: AgentContext,
  input: Record<string, unknown>,
  label: string,
  isCount: boolean,
): Promise<DirectResult> {
  const r = (await runReadTool('get_tasks', input, ctx)) as { nombre: number; taches: TaskRow[] };
  const header = `**${r.nombre} tâche(s) ${label}.**`;
  if (isCount) return { markdown: header, sources: [SRC.get_tasks] };
  const rows = r.taches.map((t) => [
    t.titre,
    dateFr(t.echeance),
    t.lead ?? '—',
    t.terminee ? 'terminée' : t.en_retard ? 'en retard' : 'à faire',
  ]);
  return {
    markdown: `${header}\n\n${table(['Titre', 'Échéance', 'Lead', 'Statut'], rows, 'Aucune tâche.')}`,
    sources: [SRC.get_tasks],
  };
}

type ApptRow = { titre: string; debut: string; effectue: boolean; lead: string | null };

async function renderAppointments(
  ctx: AgentContext,
  range: { from?: string; to?: string },
  label: string,
  isCount: boolean,
): Promise<DirectResult> {
  const r = (await runReadTool('get_calendar_events', range, ctx)) as { nombre: number; rendez_vous: ApptRow[] };
  const header = `**${r.nombre} rendez-vous ${label}.**`;
  if (isCount) return { markdown: header, sources: [SRC.get_calendar_events] };
  const rows = r.rendez_vous.map((a) => [a.titre, dateTimeFr(a.debut), a.lead ?? '—', a.effectue ? 'effectué' : '']);
  return {
    markdown: `${header}\n\n${table(['Titre', 'Début', 'Lead', ''], rows, 'Aucun rendez-vous sur cette période.')}`,
    sources: [SRC.get_calendar_events],
  };
}

type InqRow = { type: string; statut: string; recue_le: string; lead: string | null; message: string };

async function renderInquiries(ctx: AgentContext, status: string | undefined, isCount: boolean): Promise<DirectResult> {
  const r = (await runReadTool('get_inquiries', status ? { status } : {}, ctx)) as {
    nombre: number;
    demandes: InqRow[];
  };
  const header = `**${r.nombre} demande(s)${status ? ` « ${status} »` : ''}.**`;
  if (isCount) return { markdown: header, sources: [SRC.get_inquiries] };
  const rows = r.demandes.map((i) => [
    i.type,
    i.statut,
    dateFr(i.recue_le),
    i.lead ?? '—',
    i.message.length > 80 ? `${i.message.slice(0, 80)}…` : i.message,
  ]);
  return {
    markdown: `${header}\n\n${table(['Type', 'Statut', 'Reçue le', 'Lead', 'Message'], rows, 'Aucune demande.')}`,
    sources: [SRC.get_inquiries],
  };
}
