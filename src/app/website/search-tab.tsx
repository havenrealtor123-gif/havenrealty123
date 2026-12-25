import Link from 'next/link';
import { SubmitButton } from '../../components/form-controls';
import { canPublish, getAgentMls } from '../../lib/mls/agent';
import { DEFAULT_SETTINGS, idxLink, type SiteSettings } from '../../lib/mls/market';
import { rows } from '../../lib/mls/server';
import { Card } from '../../lib/ui/primitives';
import { saveSearchSettings } from './search-settings-actions';

const NEEDS = 'Demande une clé IDX, l’accord du MLS, un compte connecté et un profil dans la devise du MLS.';

/** "Mon site web", tab "Recherche": what visitors can search, and where listings come from. */
export async function SearchTab({ tenant, saved }: { tenant: string; saved: boolean }) {
  const agent = await getAgentMls();
  if (!agent || agent.tenant !== tenant) return <Card title="Recherche"><p className="muted">Réglages indisponibles pour cet espace.</p></Card>;
  const { db, features } = agent;
  const online = () => db.from('properties').select('id', { count: 'exact', head: true }).eq('tenant_id', tenant).eq('published', true);
  const [row, idx, manual, mls] = await Promise.all([db.from('mls_site_settings').select('site_mode, search_form, alerts, auto_publish').eq('tenant_id', tenant).maybeSingle(), features.idx_connect ? idxLink(db, tenant) : null, online().eq('source', 'manual'), online().neq('source', 'manual')]);
  const settings = { ...DEFAULT_SETTINGS, ...(rows<SiteSettings | null>(row) ?? {}) };
  const publishable = agent.links.some((link) => link.connection && canPublish(link.config));
  const check = (name: string, label: string, help: string, on: boolean, open: boolean) => (
    <label className="list-row"><input type="checkbox" className="check" name={name} defaultChecked={on && open} disabled={!open || !agent.canEdit} /><span className="grow"><strong>{label}</strong><span className="small muted" style={{ display: 'block' }}>{help}</span></span></label>
  );
  return (
    <form action={saveSearchSettings}>
      {saved ? <p className="form-msg ok" role="status" style={{ marginBottom: 16 }}>Réglages enregistrés.</p> : null}
      <div className="grid two">
        <div className="stack">
          <Card title="Recherche sur le site" sub="Pour le site complet et pour la micropage, avec un seul formulaire.">
            {check('search_form', 'Formulaire HAVEN Property Search', features.property_search ? 'Achat ou location, lieu, type, prix, chambres, équipements. La micropage garde toujours son formulaire ; décoché, elle ne propose ni le MLS ni les alertes.' : 'Pas encore ouvert à votre espace par l’administrateur HAVEN.', settings.search_form, features.property_search)}
            {check('alerts', 'Alertes des visiteurs', features.smart_matching ? 'Un visiteur enregistre sa recherche ; vous êtes prévenu quand un nouveau bien y correspond.' : 'Pas encore ouvertes à votre espace.', settings.alerts, features.smart_matching)}
          </Card>
          <Card title="Étendue de la recherche">
            {([['standard', 'Local : mes biens publiés', 'Vos biens HAVEN et vos annonces MLS publiées. Aucun compte Flexmls nécessaire.', true], ['idx', 'Hybride : mes biens, puis tout le MLS (IDX)', idx ? 'Vos biens d’abord, puis ceux des autres agences avec les mentions obligatoires.' : NEEDS, Boolean(idx)], ['idx_only', 'IDX seul : le MLS uniquement', idx ? 'Les résultats viennent du MLS seul. Vos biens ajoutés à la main n’apparaissent plus dans la recherche ; ils restent sur votre page d’accueil.' : NEEDS, Boolean(idx)]] as const).map(([value, label, help, open]) => (
              <label className="list-row" key={value}><input type="radio" name="site_mode" value={value} defaultChecked={(idx ? settings.site_mode : 'standard') === value} disabled={!open || !agent.canEdit} /><span className="grow"><strong>{label}</strong><span className="small muted" style={{ display: 'block' }}>{help}</span></span></label>
            ))}
          </Card>
        </div>
        <div className="stack" style={{ alignContent: 'start' }}>
          <Card title="Sources en ligne">
            <dl className="facts"><div><dt>Biens ajoutés à la main</dt><dd>{manual.count ?? 0}</dd></div><div><dt>Annonces MLS publiées</dt><dd>{mls.count ?? 0}</dd></div></dl>
            <p className="small muted" style={{ marginTop: 10 }}>Chaque bien se publie ou se retire depuis <Link href="/properties">Propriétés</Link>.</p>
          </Card>
          <Card title="Publication des annonces MLS">
            {check('auto_publish', 'Publier automatiquement mes nouvelles annonces MLS', publishable ? 'Concerne les prochaines annonces reçues. Celles déjà importées gardent votre choix.' : 'Disponible lorsque votre licence MLS permet l’affichage public.', settings.auto_publish, publishable)}
          </Card>
          {agent.canEdit ? <SubmitButton icon="check">Enregistrer</SubmitButton> : null}
        </div>
      </div>
    </form>
  );
}
