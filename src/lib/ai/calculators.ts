import type Anthropic from '@anthropic-ai/sdk';

/**
 * Deterministic real-estate calculators, run server-side.
 *
 * The maths happens here, not in the model: Claude calls a tool, gets exact
 * figures back, then explains the inputs, assumptions, formula, result and
 * limits. Every result carries the mandatory indicative-simulation disclaimer.
 *
 * These functions never invent a jurisdiction-specific legal or tax value
 * (notary fees, transfer tax, DTI caps…). Such rates are inputs the agent
 * provides; when one is missing the result says the figure is an assumption to
 * verify, instead of filling it in.
 */

export const DISCLAIMER =
  'Simulation indicative basée sur les informations disponibles au moment du calcul. Elle doit être vérifiée par un professionnel local, un courtier, un avocat, un notaire, un comptable ou l’autorité compétente selon le sujet.';

type Input = Record<string, unknown>;

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(/\s/g, '').replace(',', '.')) : Number(v);
  return Number.isFinite(n) ? n : null;
};
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Fixed-rate amortised monthly payment. */
function monthlyPayment(principal: number, annualRatePct: number, years: number): number {
  const n = Math.round(years * 12);
  if (n <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / n;
  const factor = Math.pow(1 + r, n);
  return (principal * r * factor) / (factor - 1);
}

export const CALCULATOR_TOOLS: Anthropic.Tool[] = [
  {
    name: 'calculate_mortgage',
    description:
      'Calcule la mensualité d’un prêt immobilier à taux fixe, le coût total et le total des intérêts. Fournir le capital emprunté, OU le prix du bien et l’apport. Le taux et la durée sont des hypothèses fournies par l’agent, jamais inventées.',
    input_schema: {
      type: 'object',
      properties: {
        principal: { type: 'number', description: 'Capital emprunté. À défaut, utiliser property_price - down_payment.' },
        property_price: { type: 'number' },
        down_payment: { type: 'number', description: 'Apport. Défaut 0.' },
        annual_rate_percent: { type: 'number', description: 'Taux annuel en %. Obligatoire.' },
        years: { type: 'number', description: 'Durée en années. Obligatoire.' },
        currency: { type: 'string' },
      },
      required: ['annual_rate_percent', 'years'],
      additionalProperties: false,
    },
  },
  {
    name: 'calculate_closing_costs',
    description:
      'Estime les frais d’acquisition / de clôture. Fournir soit un taux (rate_percent) en hypothèse, soit une liste de frais détaillés. Ne jamais supposer un taux légal propre à une juridiction : si aucun n’est fourni, le signaler.',
    input_schema: {
      type: 'object',
      properties: {
        property_price: { type: 'number' },
        rate_percent: { type: 'number', description: 'Taux de frais en % (hypothèse fournie).' },
        itemized: {
          type: 'array',
          description: 'Frais détaillés, en montant.',
          items: { type: 'object', properties: { label: { type: 'string' }, amount: { type: 'number' } } },
        },
        currency: { type: 'string' },
      },
      required: ['property_price'],
      additionalProperties: false,
    },
  },
  {
    name: 'calculate_rental_yield',
    description: 'Calcule le rendement locatif brut et net. Les charges annuelles sont une hypothèse fournie.',
    input_schema: {
      type: 'object',
      properties: {
        property_price: { type: 'number' },
        monthly_rent: { type: 'number' },
        annual_charges: { type: 'number', description: 'Charges, taxes et frais annuels. Défaut 0.' },
        currency: { type: 'string' },
      },
      required: ['property_price', 'monthly_rent'],
      additionalProperties: false,
    },
  },
  {
    name: 'calculate_cash_flow',
    description: 'Calcule le cash-flow mensuel et annuel d’un investissement locatif, vacance incluse si fournie.',
    input_schema: {
      type: 'object',
      properties: {
        monthly_rent: { type: 'number' },
        monthly_mortgage: { type: 'number', description: 'Mensualité de prêt. Défaut 0.' },
        monthly_charges: { type: 'number', description: 'Charges mensuelles. Défaut 0.' },
        vacancy_rate_percent: { type: 'number', description: 'Taux de vacance en %. Défaut 0.' },
        currency: { type: 'string' },
      },
      required: ['monthly_rent'],
      additionalProperties: false,
    },
  },
  {
    name: 'estimate_commission',
    description: 'Estime une commission d’agence à partir d’un prix et d’un taux (hypothèse fournie).',
    input_schema: {
      type: 'object',
      properties: {
        price: { type: 'number' },
        rate_percent: { type: 'number' },
        split_percent: { type: 'number', description: 'Part de l’agent en % de la commission, si pertinent.' },
        currency: { type: 'string' },
      },
      required: ['price', 'rate_percent'],
      additionalProperties: false,
    },
  },
  {
    name: 'calculate_roi',
    description: 'Calcule le retour sur investissement annuel et le seuil de rentabilité (années) d’un investissement.',
    input_schema: {
      type: 'object',
      properties: {
        total_investment: { type: 'number' },
        annual_net_income: { type: 'number' },
        currency: { type: 'string' },
      },
      required: ['total_investment', 'annual_net_income'],
      additionalProperties: false,
    },
  },
  {
    name: 'buy_vs_rent',
    description: 'Compare le coût mensuel d’un achat (mensualité + charges) à celui d’une location.',
    input_schema: {
      type: 'object',
      properties: {
        monthly_mortgage: { type: 'number' },
        monthly_owner_charges: { type: 'number', description: 'Charges propriétaire mensuelles. Défaut 0.' },
        monthly_rent: { type: 'number' },
        currency: { type: 'string' },
      },
      required: ['monthly_mortgage', 'monthly_rent'],
      additionalProperties: false,
    },
  },
  {
    name: 'compare_properties',
    description:
      'Compare plusieurs biens : prix au m², et rendement locatif brut quand un loyer mensuel est fourni. Classe du meilleur rendement au moins bon.',
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              price: { type: 'number' },
              surface: { type: 'number' },
              monthly_rent: { type: 'number' },
            },
            required: ['label', 'price'],
          },
        },
        currency: { type: 'string' },
      },
      required: ['items'],
      additionalProperties: false,
    },
  },
];

export const CALCULATOR_NAMES = new Set(CALCULATOR_TOOLS.map((t) => t.name));

/** Run a calculator and return structured figures + the mandatory disclaimer. */
export function runCalculator(name: string, rawInput: unknown): unknown {
  const input = (rawInput ?? {}) as Input;
  const currency = typeof input.currency === 'string' ? input.currency : undefined;
  const withMeta = (body: Record<string, unknown>, hypotheses: Record<string, unknown>) => ({
    ...body,
    devise: currency ?? null,
    hypotheses,
    avertissement: DISCLAIMER,
  });

  switch (name) {
    case 'calculate_mortgage': {
      const rate = num(input.annual_rate_percent);
      const years = num(input.years);
      let principal = num(input.principal);
      if (principal == null) {
        const price = num(input.property_price);
        const down = num(input.down_payment) ?? 0;
        if (price != null) principal = Math.max(0, price - down);
      }
      if (principal == null || rate == null || years == null)
        return { erreur: 'Fournir (principal ou property_price) + annual_rate_percent + years.' };
      const payment = monthlyPayment(principal, rate, years);
      const n = Math.round(years * 12);
      const totalCost = payment * n;
      return withMeta(
        {
          mensualite: round2(payment),
          nombre_mensualites: n,
          cout_total_du_credit: round2(totalCost),
          total_interets: round2(totalCost - principal),
        },
        { capital: round2(principal), taux_annuel_pourcent: rate, duree_annees: years },
      );
    }

    case 'calculate_closing_costs': {
      const price = num(input.property_price);
      if (price == null) return { erreur: 'property_price requis.' };
      const items = Array.isArray(input.itemized) ? (input.itemized as Input[]) : [];
      if (items.length > 0) {
        const detail = items.map((i) => ({ poste: String(i.label ?? ''), montant: round2(num(i.amount) ?? 0) }));
        const total = detail.reduce((s, d) => s + d.montant, 0);
        return withMeta(
          { frais_total: round2(total), detail, part_du_prix_pourcent: round2((total / price) * 100) },
          { prix: price, mode: 'frais détaillés fournis' },
        );
      }
      const rate = num(input.rate_percent);
      if (rate == null)
        return {
          info: 'Aucun taux ni frais détaillés fournis. Les frais d’acquisition dépendent de la juridiction (droits de mutation, frais de notaire, taxes locales) et ne doivent pas être supposés : demander le taux applicable ou le détail des frais, ou renvoyer vers une source officielle locale.',
          prix: price,
          devise: currency ?? null,
        };
      return withMeta(
        { frais_total: round2((price * rate) / 100), part_du_prix_pourcent: rate },
        { prix: price, taux_frais_pourcent: rate, note: 'Taux fourni en hypothèse, à vérifier localement.' },
      );
    }

    case 'calculate_rental_yield': {
      const price = num(input.property_price);
      const rent = num(input.monthly_rent);
      if (price == null || rent == null || price <= 0) return { erreur: 'property_price (>0) et monthly_rent requis.' };
      const annualRent = rent * 12;
      const charges = num(input.annual_charges) ?? 0;
      return withMeta(
        {
          loyer_annuel: round2(annualRent),
          rendement_brut_pourcent: round2((annualRent / price) * 100),
          rendement_net_pourcent: round2(((annualRent - charges) / price) * 100),
        },
        { prix: price, loyer_mensuel: rent, charges_annuelles: charges },
      );
    }

    case 'calculate_cash_flow': {
      const rent = num(input.monthly_rent);
      if (rent == null) return { erreur: 'monthly_rent requis.' };
      const mortgage = num(input.monthly_mortgage) ?? 0;
      const charges = num(input.monthly_charges) ?? 0;
      const vacancy = num(input.vacancy_rate_percent) ?? 0;
      const effectiveRent = rent * (1 - vacancy / 100);
      const monthly = effectiveRent - mortgage - charges;
      return withMeta(
        { cash_flow_mensuel: round2(monthly), cash_flow_annuel: round2(monthly * 12), loyer_effectif_mensuel: round2(effectiveRent) },
        { loyer: rent, mensualite_pret: mortgage, charges_mensuelles: charges, vacance_pourcent: vacancy },
      );
    }

    case 'estimate_commission': {
      const price = num(input.price);
      const rate = num(input.rate_percent);
      if (price == null || rate == null) return { erreur: 'price et rate_percent requis.' };
      const commission = (price * rate) / 100;
      const split = num(input.split_percent);
      return withMeta(
        {
          commission_totale: round2(commission),
          part_agent: split != null ? round2((commission * split) / 100) : null,
        },
        { prix: price, taux_pourcent: rate, part_agent_pourcent: split ?? null },
      );
    }

    case 'calculate_roi': {
      const invest = num(input.total_investment);
      const income = num(input.annual_net_income);
      if (invest == null || income == null || invest <= 0) return { erreur: 'total_investment (>0) et annual_net_income requis.' };
      return withMeta(
        {
          roi_annuel_pourcent: round2((income / invest) * 100),
          seuil_rentabilite_annees: income > 0 ? round2(invest / income) : null,
        },
        { investissement_total: invest, revenu_net_annuel: income },
      );
    }

    case 'buy_vs_rent': {
      const mortgage = num(input.monthly_mortgage);
      const rent = num(input.monthly_rent);
      if (mortgage == null || rent == null) return { erreur: 'monthly_mortgage et monthly_rent requis.' };
      const ownerCharges = num(input.monthly_owner_charges) ?? 0;
      const buyCost = mortgage + ownerCharges;
      return withMeta(
        {
          cout_mensuel_achat: round2(buyCost),
          cout_mensuel_location: round2(rent),
          difference_mensuelle: round2(buyCost - rent),
          plus_avantageux: buyCost < rent ? 'achat' : buyCost > rent ? 'location' : 'équivalent',
        },
        {
          note: 'Comparaison de trésorerie mensuelle seulement : n’intègre ni la constitution de patrimoine, ni la fiscalité, ni l’évolution des prix.',
        },
      );
    }

    case 'compare_properties': {
      const items = Array.isArray(input.items) ? (input.items as Input[]) : [];
      if (items.length === 0) return { erreur: 'items requis.' };
      const rows = items.map((i) => {
        const price = num(i.price) ?? 0;
        const surface = num(i.surface);
        const rent = num(i.monthly_rent);
        return {
          bien: String(i.label ?? ''),
          prix: price,
          prix_au_m2: surface && surface > 0 ? round2(price / surface) : null,
          rendement_brut_pourcent: rent != null && price > 0 ? round2(((rent * 12) / price) * 100) : null,
        };
      });
      const ranked = [...rows].sort(
        (a, b) => (b.rendement_brut_pourcent ?? -Infinity) - (a.rendement_brut_pourcent ?? -Infinity),
      );
      return withMeta({ biens: rows, classement_par_rendement: ranked.map((r) => r.bien) }, { nombre: rows.length });
    }

    default:
      return { erreur: `Calculateur inconnu : ${name}` };
  }
}
