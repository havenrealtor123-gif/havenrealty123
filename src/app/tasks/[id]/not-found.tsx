import { CrmNotFound } from '../../../components/crm-not-found';

export default function TaskNotFound() {
  return <CrmNotFound active="tasks" text="Cette tâche n’existe pas ou n’est plus accessible." href="/tasks" back="Voir les tâches" />;
}
