import { notFound } from 'next/navigation';
import { Surface } from '../../components/surface';

const screens = ['index', 'login', 'add-property', 'ai-assistant', 'analytics', 'calendar', 'lead-detail', 'leads', 'pipeline', 'properties', 'property-detail', 'public-preview', 'settings', 'tasks', 'website'];
const titles: Record<string, string> = { website: 'Mon site web', login: 'Connexion', 'public-preview': 'Aperçu public' };

export const dynamicParams = false;
export function generateStaticParams() { return screens.map(screen => ({ screen: screen + '.html' })); }
export async function generateMetadata({ params }: PageProps<'/[screen]'>) {
  const page = (await params).screen.slice(0, -5);
  return { title: (titles[page] ?? 'Haven CRM') + ' — Haven' };
}
export default async function Screen({ params }: PageProps<'/[screen]'>) {
  const { screen } = await params;
  const page = screen.slice(0, -5);
  if (!screen.endsWith('.html') || !screens.includes(page)) notFound();
  return <Surface page={page} />;
}
