'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Ico } from '../../lib/ui/icons';
import { Badge } from '../../lib/ui/primitives';
import {
  HAVEN_SUFFIX,
  PLAN_FEATURES,
  dnsRecords,
  effectiveSlug,
  normalizedDomain,
  primaryDomain,
  slugIssue,
  subdomainAddress,
  validDomain,
  type Domain,
  type WebsiteConfig,
} from './constants';
import {
  addDomain,
  checkSlugAvailability,
  disconnectDomain,
  reconnectDomain,
  removeDomain,
  saveSlug,
  setPrimaryDomain,
  verifyDomain,
} from './actions';

function copyText(value: string) {
  try {
    void navigator.clipboard.writeText(value);
  } catch {
    /* clipboard unavailable */
  }
}

export function DomainsPanel({
  config,
  company,
  plan,
  canEdit,
  vitrineHref,
}: {
  config: WebsiteConfig;
  company: string;
  plan: string;
  canEdit: boolean;
  vitrineHref: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const premium = plan !== 'Standard';
  const currentSlug = effectiveSlug(config, company);

  const [slug, setSlug] = useState(config.slug || currentSlug);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [toast, setToast] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addError, setAddError] = useState('');

  const [dnsId, setDnsId] = useState<string | null>(null);
  const [own, setOwn] = useState(false);
  const [cfg, setCfg] = useState(false);
  const [dnsError, setDnsError] = useState('');

  const [subOpen, setSubOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(plan === 'Premium' ? 'Professional' : plan === 'Team' ? 'Team' : 'Starter');

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okMsg: string) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        setToast(okMsg);
        router.refresh();
      } else {
        setToast(res.error ?? 'Action impossible.');
      }
    });

  // --- sub-domain -----------------------------------------------------------
  const checkSlug = () => {
    const value = slug.trim().toLowerCase();
    setSlug(value);
    start(async () => {
      const result = await checkSlugAvailability(value);
      setFeedback({ ok: result.ok, msg: result.ok ? 'Sous-domaine disponible dans HAVEN.' : result.error ?? 'Vérification impossible.' });
    });
  };
  const onSaveSlug = () => {
    const issue = slugIssue(slug.trim().toLowerCase(), config.slug);
    if (issue) {
      setFeedback({ ok: false, msg: issue });
      return;
    }
    run(() => saveSlug(slug.trim().toLowerCase()), 'Sous-domaine enregistré dans HAVEN.');
  };

  // --- custom domains -------------------------------------------------------
  const onAdd = () => {
    const name = normalizedDomain(addName);
    if (!validDomain(name)) {
      setAddError('Saisissez un nom de domaine valide (par exemple alexmorgan.com).');
      return;
    }
    setAddError('');
    start(async () => {
      const res = await addDomain(name);
      if (res.ok) {
        setAddOpen(false);
        setAddName('');
        setToast('Domaine ajouté. Configuration DNS à simuler.');
        router.refresh();
      } else {
        setAddError(res.error ?? 'Ajout impossible.');
      }
    });
  };

  const dnsDomain = config.domains.find((d) => d.id === dnsId) ?? null;
  const openDns = (d: Domain) => {
    setDnsId(d.id);
    setOwn(d.status === 'verified');
    setCfg(d.status === 'verified');
    setDnsError('');
  };
  const onVerify = () => {
    if (!own || !cfg) {
      setDnsError('Les deux étapes simulées doivent être validées.');
      return;
    }
    if (!dnsId) return;
    start(async () => {
      const res = await verifyDomain(dnsId);
      if (res.ok) {
        setDnsId(null);
        setToast('DNS et HTTPS validés en simulation uniquement.');
        router.refresh();
      } else {
        setDnsError(res.error ?? 'Vérification impossible.');
      }
    });
  };

  const domainStatus = (d: Domain): [string, string] => {
    if (!premium) return ['Suspendu · plan Standard', 'gray'];
    if (d.status === 'verified') return ['Connecté (simulation)', 'green'];
    if (d.status === 'disconnected') return ['Déconnecté', 'gray'];
    return ['DNS à configurer', 'amber'];
  };

  const verifiedCount = config.domains.filter((d) => d.status === 'verified' && premium).length;

  return (
    <>
      {toast ? (
        <div className="notice" role="status" style={{ marginBottom: 14 }}>
          <Ico name="check" sm /> {toast}
        </div>
      ) : null}

      <div className="v3-domain-intro">
        <div>
          <div className="inline v3-wrap">
            <h2>Mes domaines</h2>
            <Badge tone="amber">Mode démonstration</Badge>
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>
            Personnalisez l’adresse de votre site immobilier, sans changer son contenu ni vos données CRM.
          </p>
        </div>
        {premium ? (
          <button type="button" className="btn primary" disabled={!canEdit} onClick={() => setAddOpen(true)}>
            <Ico name="plus" /> Ajouter un domaine
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={() => setSubOpen(true)}>
            <Ico name="plus" /> Ajouter un domaine
          </button>
        )}
      </div>

      <div className="notice v3-domain-notice">
        <Ico name="shield" />
        <div>
          <strong>Simulation locale uniquement</strong>
          <p className="small">
            Aucune adresse n’est réservée sur Internet. La configuration DNS, la vérification de propriété et le
            certificat HTTPS seront reliés à l’hébergeur dans la version serveur. N’appliquez pas les exemples DNS à un
            vrai domaine.
          </p>
        </div>
      </div>

      <div className="grid three v3-domain-kpis">
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Ico name="globe" />
            </span>
          </div>
          <div className="muted small">Adresse principale</div>
          <div className="v3-domain-value">{primaryDomain(config, company)}</div>
        </div>
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Ico name="building" />
            </span>
          </div>
          <div className="muted small">Domaines personnalisés</div>
          <div className="value mono">{config.domains.length}</div>
        </div>
        <div className="card kpi">
          <div className="kpi-top">
            <span className="kpi-icon">
              <Ico name="check" />
            </span>
          </div>
          <div className="muted small">Connexions simulées</div>
          <div className="value mono">{verifiedCount}</div>
        </div>
      </div>

      <div className="v3-domains-grid">
        <div className="stack">
          {/* Sub-domain */}
          <section className="card pad">
            <div className="card-head">
              <div>
                <h2>Sous-domaine Haven</h2>
                <p className="small muted">Inclus avec tous les abonnements</p>
              </div>
              <Badge tone="green">Inclus</Badge>
            </div>
            <div className="v3-domain-current">
              <span className="kpi-icon">
                <Ico name="globe" />
              </span>
              <div className="grow">
                <strong>{subdomainAddress(config, company)}</strong>
                <p className="small muted">Adresse de démonstration · toujours disponible localement</p>
              </div>
              {config.primaryDomainId === 'haven' ? <Badge tone="purple">Principal</Badge> : null}
            </div>
            <div className="form-field">
              <label htmlFor="v3-slug">Identifiant personnalisé</label>
              <div className="v3-slug-group">
                <input
                  id="v3-slug"
                  value={slug}
                  maxLength={60}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={!canEdit}
                  onChange={(e) => setSlug(e.target.value)}
                />
                <span>.{HAVEN_SUFFIX}</span>
              </div>
              <p className="small muted">
                Exemple : {(slug.trim().toLowerCase() || 'mon-agence') + '.' + HAVEN_SUFFIX}
              </p>
              {feedback ? (
                <p className={`v3-feedback ${feedback.ok ? 'success' : 'error'}`} role="status">
                  {feedback.msg}
                </p>
              ) : null}
            </div>
            <div className="inline v3-wrap">
              <button type="button" className="btn ghost" onClick={checkSlug}>
                <Ico name="search" /> Vérifier la disponibilité
              </button>
              <button type="button" className="btn primary" disabled={!canEdit || pending} onClick={onSaveSlug}>
                <Ico name="check" /> Enregistrer
              </button>
            </div>
            <hr className="divider" />
            <div className="inline v3-wrap">
              <button type="button" className="btn ghost" onClick={() => copyText(subdomainAddress(config, company))}>
                <Ico name="copy" /> Copier l’adresse
              </button>
              {config.primaryDomainId !== 'haven' ? (
                <button
                  type="button"
                  className="btn ghost"
                  disabled={!canEdit || pending}
                  onClick={() => run(() => setPrimaryDomain('haven'), 'Adresse principale enregistrée.')}
                >
                  <Ico name="check" /> Définir principal
                </button>
              ) : null}
            </div>
          </section>

          {/* Custom domains */}
          <section className="card pad">
            <div className="card-head">
              <div>
                <h2>Domaines personnalisés</h2>
                <p className="small muted">Connectez un domaine acheté auprès de votre fournisseur.</p>
              </div>
              <Badge tone="purple">Premium</Badge>
            </div>

            {!premium ? (
              <div className="notice v3-domain-notice">
                <Ico name="lock" />
                <div>
                  <strong>Disponible avec Premium</strong>
                  <p className="small">Les domaines existants restent enregistrés mais suspendus en Standard.</p>
                  <button type="button" className="btn ghost" onClick={() => setSubOpen(true)}>
                    <Ico name="arrow" /> Gérer mon abonnement
                  </button>
                </div>
              </div>
            ) : null}

            {config.domains.length === 0 ? (
              <div className="v3-domain-empty">
                <span className="kpi-icon">
                  <Ico name="globe" />
                </span>
                <h3>Aucun domaine personnalisé</h3>
                <p className="muted small">
                  Ajoutez par exemple monagence.com. Vous restez propriétaire du domaine chez votre fournisseur.
                </p>
                {premium ? (
                  <button type="button" className="btn primary" disabled={!canEdit} onClick={() => setAddOpen(true)}>
                    <Ico name="plus" /> Connecter mon domaine
                  </button>
                ) : (
                  <button type="button" className="btn primary" onClick={() => setSubOpen(true)}>
                    <Ico name="plus" /> Découvrir Premium
                  </button>
                )}
              </div>
            ) : (
              config.domains.map((d) => {
                const [label, color] = domainStatus(d);
                const active = premium && d.status === 'verified';
                return (
                  <div className="v3-domain-row" key={d.id}>
                    <span className="kpi-icon">
                      <Ico name="globe" />
                    </span>
                    <div className="v3-domain-info">
                      <div className="inline v3-wrap">
                        <strong>{d.name}</strong>
                        {config.primaryDomainId === d.id ? <Badge tone="purple">Principal</Badge> : null}
                      </div>
                      <div className="small muted">Domaine personnalisé</div>
                      <div className="inline v3-wrap" style={{ marginTop: 7 }}>
                        <Badge tone={color}>{label}</Badge>
                        {active ? (
                          <span className="small muted">
                            <Ico name="lock" sm /> HTTPS simulé
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="v3-domain-actions">
                      {premium ? (
                        d.status === 'disconnected' ? (
                          <button
                            type="button"
                            className="btn ghost"
                            disabled={!canEdit || pending}
                            onClick={() => run(() => reconnectDomain(d.id), 'Domaine reconnecté. Configurez le DNS.')}
                          >
                            <Ico name="globe" /> Reconnecter
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={active ? 'btn ghost' : 'btn primary'}
                            onClick={() => openDns(d)}
                          >
                            <Ico name="settings" /> {active ? 'Voir DNS' : 'Configurer DNS'}
                          </button>
                        )
                      ) : null}
                      {active && config.primaryDomainId !== d.id ? (
                        <button
                          type="button"
                          className="btn ghost"
                          disabled={!canEdit || pending}
                          onClick={() => run(() => setPrimaryDomain(d.id), 'Adresse principale enregistrée.')}
                        >
                          <Ico name="check" /> Définir principal
                        </button>
                      ) : null}
                      <button type="button" className="icon-btn" title="Copier le domaine" aria-label="Copier le domaine" onClick={() => copyText(d.name)}>
                        <Ico name="copy" />
                      </button>
                      {premium && d.status !== 'disconnected' ? (
                        <button
                          type="button"
                          className="icon-btn"
                          title="Déconnecter"
                          aria-label="Déconnecter"
                          disabled={!canEdit || pending}
                          onClick={() => run(() => disconnectDomain(d.id), 'Domaine déconnecté. Le sous-domaine reste disponible.')}
                        >
                          <Ico name="x" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="icon-btn"
                        title="Retirer le domaine"
                        aria-label="Retirer le domaine"
                        disabled={!canEdit || pending}
                        onClick={() => run(() => removeDomain(d.id), 'Domaine retiré.')}
                      >
                        <Ico name="trash" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>

        <div className="stack">
          <section className="card pad">
            <div className="card-head">
              <h2>Votre abonnement</h2>
              <Badge tone={premium ? 'purple' : 'gray'}>{premium ? 'Premium' : 'Standard'}</Badge>
            </div>
            <p className="small muted">
              Fonctionnalités prévues dans les offres commerciales. Tarifs de démonstration, aucune facturation.
            </p>
            <div className="v3-plan-compare">
              <div>
                <strong>Standard</strong>
                <strong>Premium</strong>
              </div>
              {PLAN_FEATURES.map(([label, a, b]) => (
                <div key={label}>
                  <span>{label}</span>
                  <span>{a ? <Ico name="check" sm /> : '—'}</span>
                  <span>{b ? <Ico name="check" sm /> : '—'}</span>
                </div>
              ))}
            </div>
            <button type="button" className="btn block" onClick={() => setSubOpen(true)}>
              <Ico name="settings" /> Gérer mon abonnement
            </button>
          </section>

          <section className="card pad">
            <div className="card-head">
              <h2>Comment ça marche ?</h2>
            </div>
            <div className="v3-domain-steps">
              {[
                ['Choisissez votre adresse', 'Personnalisez le sous-domaine Haven ou ajoutez votre domaine.'],
                ['Configurez le DNS', 'Dans la version réelle, les valeurs seront fournies par l’hébergeur.'],
                ['Vérifiez la connexion', 'Simulez les étapes de propriété, de DNS et de HTTPS.'],
                ['Définissez l’adresse principale', 'Le même catalogue et les mêmes formulaires restent reliés au CRM.'],
              ].map(([a, b], i) => (
                <div key={a}>
                  <span>{i + 1}</span>
                  <div>
                    <strong>{a}</strong>
                    <p className="small muted">{b}</p>
                  </div>
                </div>
              ))}
            </div>
            <hr className="divider" />
            <p className="small muted">
              L’achat et le renouvellement du domaine restent à votre charge. Le sous-domaine Haven ne nécessite pas
              d’achat séparé.
            </p>
          </section>

          <section className="card pad">
            <h2>Aperçu de votre site</h2>
            <p className="small muted" style={{ margin: '8px 0 12px' }}>
              Le lien local fonctionne quel que soit le domaine choisi. Le nom de domaine affiché n’est pas une URL
              déployée.
            </p>
            <a className="btn block" href={vitrineHref} target="_blank" rel="noreferrer">
              <Ico name="external" /> Ouvrir mon site
            </a>
          </section>
        </div>
      </div>

      {/* Add-domain modal */}
      {addOpen ? (
        <ModalShell onClose={() => setAddOpen(false)} title="Connecter un domaine personnalisé">
          <div className="stack">
            <p className="muted small">
              Utilisez un domaine dont vous êtes propriétaire. Aucun achat ni changement DNS ne sera effectué par cette
              simulation.
            </p>
            <div className="form-field">
              <label htmlFor="add-domain">Nom de domaine</label>
              <input
                id="add-domain"
                value={addName}
                maxLength={253}
                spellCheck={false}
                autoComplete="off"
                placeholder="monagence.com"
                onChange={(e) => setAddName(e.target.value)}
              />
            </div>
            <p className="small muted">
              Saisissez uniquement le domaine, sans https://, port ni chemin.
            </p>
            {addError ? (
              <p className="v2-form-error" role="alert" style={{ color: '#c0262d' }}>
                {addError}
              </p>
            ) : null}
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setAddOpen(false)}>
                Annuler
              </button>
              <button type="button" className="btn primary" disabled={pending} onClick={onAdd}>
                <Ico name="plus" /> Ajouter le domaine
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {/* Subscription modal */}
      {subOpen ? (
        <ModalShell onClose={() => setSubOpen(false)} title="Gérer mon abonnement">
          <div className="stack">
            <p className="notice" style={{ marginBottom: 14 }}>
              Sélection simulée, aucune transaction financière. Standard : sous-domaine inclus. Premium et Team : domaines
              personnalisés et option de marque blanche. En Standard, les domaines personnalisés sont suspendus sans être
              supprimés.
            </p>
            <div className="form-field">
              <label htmlFor="sub-plan">Plan</label>
              <select
                id="sub-plan"
                value={selectedPlan}
                onChange={(e) => setSelectedPlan(e.target.value)}
              >
                <option value="Starter">Standard · 29 $/mois</option>
                <option value="Professional">Premium · 59 $/mois</option>
                <option value="Team">Team (Premium) · 99 $/mois</option>
              </select>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setSubOpen(false)}>
                Annuler
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={pending}
                onClick={() => {
                  setSubOpen(false);
                  setToast('Plan de démonstration modifié.');
                }}
              >
                Changer de plan
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {/* DNS modal */}
      {dnsDomain ? (
        <ModalShell onClose={() => setDnsId(null)} title="Configuration DNS">
          <div className="stack">
            <div className="v3-domain-current">
              <span className="kpi-icon">
                <Ico name="globe" />
              </span>
              <div className="grow">
                <strong>{dnsDomain.name}</strong>
                <p className="small muted">
                  {dnsDomain.status === 'verified' ? 'Connexion déjà simulée' : 'En attente de configuration'}
                </p>
              </div>
            </div>
            <div className="notice v3-domain-notice">
              <Ico name="shield" />
              <div>
                <strong>Valeurs fictives — ne pas configurer chez votre registrar</strong>
                <p className="small">
                  Les valeurs définitives seront fournies par l’hébergeur selon le domaine. Aucun contrôle DNS réel
                  n’est effectué.
                </p>
              </div>
            </div>
            <div className="table-wrap v3-dns-table">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Nom (exemple)</th>
                    <th>Valeur (exemple)</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {dnsRecords(dnsDomain).map((r, i) => (
                    <tr key={i}>
                      {r.map((x, j) => (
                        <td key={j}>{x}</td>
                      ))}
                      <td>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Copier la valeur fictive"
                          aria-label="Copier la valeur fictive"
                          onClick={() => copyText(r[2])}
                        >
                          <Ico name="copy" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <label className="list-row">
              <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} />
              <span className="grow">Simuler la vérification de propriété du domaine</span>
            </label>
            <label className="list-row">
              <input type="checkbox" checked={cfg} onChange={(e) => setCfg(e.target.checked)} />
              <span className="grow">Simuler la validation des enregistrements DNS</span>
            </label>
            {dnsError ? (
              <p className="v2-form-error" role="alert" style={{ color: '#c0262d' }}>
                {dnsError}
              </p>
            ) : null}
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setDnsId(null)}>
                Fermer
              </button>
              <button type="button" className="btn primary" disabled={!canEdit || pending} onClick={onVerify}>
                <Ico name="check" /> Simuler la vérification DNS / HTTPS
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}
    </>
  );
}

function ModalShell({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: '#0007',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        zIndex: 1000,
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <Ico name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
