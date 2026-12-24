import { CrmNotFound } from '../../../components/crm-not-found';

export default function InquiryNotFound() {
  return <CrmNotFound active="inquiries" text="Cette demande n’existe pas ou n’est plus accessible." href="/inquiries" back="Voir les demandes" />;
}
