import { CrmNotFound } from '../../../components/crm-not-found';

export default function PropertyNotFound() {
  return <CrmNotFound active="properties" text="Ce bien n’existe pas ou n’est plus accessible." href="/properties" back="Voir les propriétés" />;
}
