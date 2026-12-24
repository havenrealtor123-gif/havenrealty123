import { CrmNotFound } from '../../../components/crm-not-found';

export default function LeadNotFound() {
  return <CrmNotFound active="leads" text="Ce prospect n’existe pas ou n’est plus accessible." href="/leads" back="Voir les leads" />;
}
