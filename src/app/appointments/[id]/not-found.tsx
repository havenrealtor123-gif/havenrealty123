import { CrmNotFound } from '../../../components/crm-not-found';

export default function AppointmentNotFound() {
  return <CrmNotFound active="calendar" text="Ce rendez-vous n’existe pas ou n’est plus accessible." href="/appointments" back="Voir le calendrier" />;
}
