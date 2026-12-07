export const layouts = ['prestige', 'luxury', 'modern', 'minimal', 'corporate'] as const;
export type Layout = typeof layouts[number];
export const plans = ['Standard', 'Premium', 'Team'] as const;
export type Plan = typeof plans[number];
export const statuses = ['Brouillon', 'Publié', 'Archivé'] as const;
export type Status = typeof statuses[number];
export const sections = ['services', 'about', 'figures', 'listings', 'areas', 'process', 'benefits', 'reviews', 'journal'] as const;
export type Section = typeof sections[number];

export interface Version {
  number: number;
  layout: Layout;
  order: Section[];
  minimum: Plan;
  status: Status;
  date: string;
  design?: import('../lib/templates/package').TemplateDesign;
}

export interface Model {
  id: string;
  name: string;
  description: string;
  versions: Version[];
}

const definitions: [Layout, string, string, Plan, Section[]][] = [
  ['prestige', 'Prestige', 'Vidéo, tons crème et or et cartes superposées.', 'Standard', []],
  ['luxury', 'Luxury', 'Immersion nocturne, grands visuels et biens en ouverture.', 'Premium', ['listings', 'about', 'reviews']],
  ['modern', 'Modern', 'Recherche dès l’accueil, composition lumineuse et annonces en grille.', 'Standard', ['listings', 'areas', 'services']],
  ['minimal', 'Minimal', 'Composition éditoriale, espaces généreux et palette ivoire.', 'Standard', ['listings', 'about', 'journal']],
  ['corporate', 'Corporate', 'Présentation de l’agence, services et chiffres clés en premier.', 'Premium', ['services', 'figures', 'about']],
];

export const defaults: Model[] = definitions.map(([id, name, description, minimum, order]) => ({
  id, name, description,
  versions: [{ number: 1, layout: id, order, minimum, status: 'Publié', date: '2026-12-04' }],
}));

export const available = (model: Model) => model.versions.findLast(v => v.status === 'Publié');
export const eligible = (actual: Plan, minimum: Plan) => plans.indexOf(actual) >= plans.indexOf(minimum);
