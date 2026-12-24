import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requestSummary } from '../../inquiries/constants';
import { createClient } from '../../../lib/supabase/server';
import { AppShell } from '../../../components/app-shell';
import { getShellData } from '../../../lib/ui/shell-data';
import { ConfirmForm } from '../../../components/form-controls';
import { PageHead, Card, Avatar, StatusBadge, Empty, ScoreRing } from '../../../lib/ui/primitives';
import { Ico } from '../../../lib/ui/icons';
import { dateFmt, todayKey, money } from '../../../lib/ui/format';
import { getAgentLocale } from '../../../lib/ui/locale';
import { getAssignees } from '../../../lib/assignees';
import {
  deleteLead,
  updateLeadInline,
  addLeadNote,
  logLeadCall,
  addLeadMessage,
  setLeadFavorites,
} from '../actions';
import { STAGES, TEMPERATURES, SOURCES } from '../constants';
import { addTask } from '../../tasks/actions';
import { PRIORITIES, TASK_STATUSES } from '../../tasks/constants';
import { TaskCheck } from '../../tasks/task-check';
import { ScheduleLeadEvent } from './schedule-lead-event';
import { ActionPopup, StageSelect, TempSelect } from './lead-detail-controls';
import { LeadMls } from './lead-mls';

export const metadata: Metadata = { title: 'Fiche lead — Haven' };

type LeadMessage = { subject: string; body: string; date: string; direction?: string };
type HistoryEntry = { text: string; at: string };
type LeadNote = { text: string; date: string };
type LeadDetails = {
  notes?: LeadNote[];
  messages?: LeadMessage[];
  favorites?: string[];
  history?: HistoryEntry[];
  created_at?: string;
};

type Lead = {
  id: string;
  name: string;
  email: string;
  phone: string;
  stage: string;
  temperature: string;
  source: string;
  notes: string;
  budget: number;
  score: number;
  assigned_to: string | null;
  details: LeadDetails | null;
};

/** A short next-action suggestion based on the lead's pipeline stage. */
function recommend(stage: string): string {
  switch (stage) {
    case 'Gagné':
      return 'Affaire conclue — demandez un avis client et proposez un suivi après-vente.';
    case 'Perdu':
      return 'Prospect perdu — archivez le dossier ou planifiez une relance à long terme.';
    case 'Négociation':
      return 'Confirmez les conditions et organisez un point pour avancer vers la signature.';
    case 'Visite':
      return 'Confirmez la visite et préparez des biens comparables.';
    case 'Qualifié':
      return 'Envoyez une sélection personnalisée et proposez une visite.';
    case 'Contacté':
      return 'Confirmez ses critères et son budget, puis qualifiez le projet.';
    default:
      return 'Appelez ce prospect rapidement pour qualifier son projet.';
  }
}

export default async function LeadDetailPage({ params }: PageProps<'/leads/[id]'>) {
  const { id } = await params;

  const shell = await getShellData();
  if (!shell) redirect('/auth/login');
  const supabase = await createClient();

  const { data: leadData } = await supabase
    .from('leads')
    .select('id, name, email, phone, stage, temperature, source, notes, budget, score, assigned_to, details')
    .eq('id', id)
    .maybeSingle();
  if (!leadData) notFound();
  const lead = leadData as Lead;
  const details = lead.details ?? {};

  const { currency } = await getAgentLocale();
  const assignees = await getAssignees();
  const assigneeEmail = lead.assigned_to ? assignees.find((a) => a.user_id === lead.assigned_to)?.email ?? null : null;

  const [tasksRes, apptRes, inqRes, leadsRes, propsRes] = await Promise.all([
    supabase.from('tasks').select('id, title, due, done, priority').eq('lead_id', id).order('due', { ascending: true, nullsFirst: false }),
    supabase.from('appointments').select('id, title, starts_at, done').eq('lead_id', id).order('starts_at', { ascending: false }),
    supabase.from('inquiries').select('id, kind, message, created_at, property_id, details').eq('lead_id', id).order('created_at', { ascending: false }),
    supabase.from('leads').select('id, name').order('name'),
    supabase.from('properties').select('id, address, city, price').order('address'),
  ]);
  const allLeads = (leadsRes.data ?? []) as { id: string; name: string }[];
  const tasks = (tasksRes.data ?? []) as { id: string; title: string; due: string | null; done: boolean; priority: string }[];
  const appointments = (apptRes.data ?? []) as { id: string; title: string; starts_at: string; done: boolean }[];
  const inquiries = (inqRes.data ?? []) as { id: string; kind: string; message: string; created_at: string; property_id: string | null; details: unknown }[];
  const properties = (propsRes.data ?? []) as { id: string; address: string; city: string; price: number }[];

  // Dynamic lists kept in `details` (see actions.ts).
  const notes = (Array.isArray(details.notes) ? details.notes : []).slice().reverse();
  const messages = (Array.isArray(details.messages) ? details.messages : []).slice().reverse();
  const journal = Array.isArray(details.history) ? details.history : [];
  const favoriteIds = Array.isArray(details.favorites) ? details.favorites : [];
  const favorites = properties.filter((p) => favoriteIds.includes(p.id));

  // Historique timeline: the "created" base entry + appointments + the activity
  // journal, newest first — like the prototype's `l.history` timeline.
  const history: { text: string; at: string | null }[] = [
    ...journal.map((h) => ({ text: h.text, at: h.at })),
    ...appointments.map((a) => ({ text: `Rendez-vous · ${a.title}`, at: a.starts_at })),
    { text: 'Prospect ajouté au CRM', at: details.created_at ?? null },
  ].sort((x, y) => (y.at ? new Date(y.at).getTime() : 0) - (x.at ? new Date(x.at).getTime() : 0));

  return (
    <AppShell active="leads" displayName={shell.displayName} company={shell.company} pendingTasks={shell.pendingTasks}>
      <PageHead
        title={lead.name}
        desc={`Fiche prospect${lead.source ? ` · ${lead.source}` : ''}`}
        actions={
          <>
            <Link className="btn" href="/leads">
              <Ico name="left" />
              Retour
            </Link>
            <ActionPopup
              leadId={lead.id}
              title="Modifier le prospect"
              submitLabel="Enregistrer"
              action={updateLeadInline}
              triggerLabel="Modifier"
              triggerIcon="edit"
            >
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="el-name">Nom complet *</label>
                  <input id="el-name" name="name" required defaultValue={lead.name} />
                </div>
                <div className="form-field">
                  <label htmlFor="el-phone">Téléphone</label>
                  <input id="el-phone" name="phone" type="tel" defaultValue={lead.phone} />
                </div>
                <div className="form-field">
                  <label htmlFor="el-email">Email *</label>
                  <input id="el-email" name="email" type="email" required defaultValue={lead.email} />
                </div>
                <div className="form-field">
                  <label htmlFor="el-budget">Budget ({currency}, 0 si inconnu)</label>
                  <input id="el-budget" name="budget" type="number" min={0} step={1} defaultValue={lead.budget} />
                </div>
                <div className="form-field">
                  <label htmlFor="el-source">Source</label>
                  <select id="el-source" name="source" defaultValue={lead.source || 'Site web'}>
                    {(SOURCES.includes(lead.source) || !lead.source ? SOURCES : [lead.source, ...SOURCES]).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="el-stage">Étape</label>
                  <select id="el-stage" name="stage" defaultValue={lead.stage}>
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="el-temp">Température</label>
                  <select id="el-temp" name="temperature" defaultValue={lead.temperature}>
                    {TEMPERATURES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="el-score">Score IA (simulé)</label>
                  <input id="el-score" name="score" type="number" min={0} max={100} defaultValue={lead.score} />
                </div>
                <div className="form-field">
                  <label htmlFor="el-assigned">Assigné à</label>
                  <select id="el-assigned" name="assigned_to" defaultValue={lead.assigned_to ?? ''}>
                    <option value="">— Non assigné —</option>
                    {assignees.map((a) => (
                      <option key={a.user_id} value={a.user_id}>
                        {a.email}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field full">
                  <label htmlFor="el-notes">Notes</label>
                  <textarea id="el-notes" name="notes" rows={3} defaultValue={lead.notes} />
                </div>
              </div>
            </ActionPopup>
            <Link className="btn" href={`/assistant?lead=${lead.id}`}>
              <Ico name="spark" />
              Analyser avec l’IA
            </Link>
            <ActionPopup
              leadId={lead.id}
              title="Rédiger un message"
              submitLabel="Enregistrer le message"
              action={addLeadMessage}
              triggerLabel="Nouveau message"
              triggerIcon="mail"
              triggerClass="btn primary"
              intro={
                <p className="notice" style={{ marginBottom: 14 }}>
                  Destinataire : {lead.email}. Ce message sera journalisé localement, pas envoyé.
                </p>
              }
            >
              <div className="form-grid">
                <div className="form-field full">
                  <label htmlFor="msg-subject">Objet *</label>
                  <input id="msg-subject" name="subject" required />
                </div>
                <div className="form-field full">
                  <label htmlFor="msg-body">Message *</label>
                  <textarea id="msg-body" name="body" rows={4} required />
                </div>
              </div>
            </ActionPopup>
          </>
        }
      />

      <div className="grid two">
        <div className="stack">
          <section className="card pad">
            <div className="profile-top">
              <Avatar name={lead.name} big />
              <div className="grow">
                <h2>{lead.name}</h2>
                {details.created_at ? (
                  <p className="small muted">Prospect depuis le {dateFmt(details.created_at)}</p>
                ) : null}
                <div className="inline" style={{ marginTop: 6 }}>
                  <StatusBadge value={lead.temperature} />
                  <StatusBadge value={lead.stage} />
                </div>
              </div>
              <ScoreRing score={lead.score} />
            </div>
            <hr className="divider" />
            <dl className="facts">
              <div className="full">
                <dt>Email</dt>
                <dd>
                  <a href={`mailto:${lead.email}`}>{lead.email}</a>
                </dd>
              </div>
              <div>
                <dt>Téléphone</dt>
                <dd>{lead.phone || '—'}</dd>
              </div>
              <div>
                <dt>Budget</dt>
                <dd>{money(lead.budget, currency)}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>{lead.source || '—'}</dd>
              </div>
              <div>
                <dt>Assigné à</dt>
                <dd>{assigneeEmail ?? '—'}</dd>
              </div>
            </dl>
            <div className="inline" style={{ marginTop: 14, flexWrap: 'wrap' }}>
              <ActionPopup
                leadId={lead.id}
                title="Journaliser un appel"
                submitLabel="Enregistrer l’appel"
                action={logLeadCall}
                triggerLabel="Journaliser un appel"
                triggerIcon="phone"
              >
                <div className="form-grid">
                  <div className="form-field full">
                    <label htmlFor="call-result">Résultat</label>
                    <select id="call-result" name="result" defaultValue="Contact établi">
                      <option>Contact établi</option>
                      <option>Messagerie</option>
                      <option>Sans réponse</option>
                    </select>
                  </div>
                  <div className="form-field full">
                    <label htmlFor="call-text">Compte rendu</label>
                    <textarea id="call-text" name="text" rows={3} />
                  </div>
                </div>
              </ActionPopup>
              <ScheduleLeadEvent leads={allLeads} leadId={lead.id} leadName={lead.name} defaultDate={todayKey()} />
              <ActionPopup
                leadId={lead.id}
                title="Nouvelle tâche"
                submitLabel="Enregistrer"
                action={addTask}
                triggerLabel="Tâche"
                triggerIcon="tasks"
              >
                <div className="form-grid">
                  <div className="form-field">
                    <label htmlFor="tk2-title">Titre *</label>
                    <input id="tk2-title" name="title" required />
                  </div>
                  <div className="form-field">
                    <label htmlFor="tk2-lead">Prospect</label>
                    <select id="tk2-lead" name="lead_id" defaultValue={lead.id}>
                      <option value="">— Aucun —</option>
                      {allLeads.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="tk2-due">Échéance *</label>
                    <input id="tk2-due" name="due" type="date" defaultValue={todayKey()} required />
                  </div>
                  <div className="form-field">
                    <label htmlFor="tk2-priority">Priorité</label>
                    <select id="tk2-priority" name="priority" defaultValue="Moyenne">
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="tk2-status">Statut</label>
                    <select id="tk2-status" name="status" defaultValue="À faire">
                      {TASK_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </ActionPopup>
              <Link className="btn" href={`/inquiries?lead=${lead.id}`}>
                <Ico name="mail" />
                Demande
              </Link>
            </div>
          </section>

          <Card title="Demandes du site immobilier" sub={`${inquiries.length} demande(s)`}>
            {inquiries.length === 0 ? (
              <Empty>Aucune demande enregistrée.</Empty>
            ) : (
              inquiries.map((q) => {
                const prop = q.property_id ? properties.find((p) => p.id === q.property_id) : null;
                return (
                  <div className="list-row" key={q.id}>
                    <span className="kpi-icon">
                      <Ico name="globe" sm />
                    </span>
                    <div className="grow">
                      <strong>{q.kind}</strong>
                      <div className="small muted">
                        {prop ? prop.address : 'Contact général'} · {dateFmt(q.created_at)}
                      </div>
                      {requestSummary(q.details) ? <div className="small">{requestSummary(q.details)}</div> : null}
                      <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0' }}>{q.message}</p>
                      {prop ? (
                        <Link className="btn ghost" href={`/properties/${prop.id}`} style={{ marginTop: 8 }}>
                          <Ico name="chevron" />
                          Voir le bien
                        </Link>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </Card>

          <Card
            title="Notes"
            action={
              <ActionPopup
                leadId={lead.id}
                title="Ajouter une note"
                submitLabel="Ajouter la note"
                action={addLeadNote}
                triggerLabel="Ajouter"
                triggerIcon="plus"
                triggerClass="btn ghost"
              >
                <div className="form-grid">
                  <div className="form-field full">
                    <label htmlFor="note-text">Note interne *</label>
                    <textarea id="note-text" name="text" rows={3} required />
                  </div>
                </div>
              </ActionPopup>
            }
          >
            {notes.length === 0 ? (
              <Empty>Aucune note.</Empty>
            ) : (
              notes.map((n, i) => (
                <div className="list-row" key={i}>
                  <div className="grow">
                    <p style={{ margin: 0 }}>{n.text}</p>
                    <p className="tiny muted">{dateFmt(n.date)} · Note interne</p>
                  </div>
                </div>
              ))
            )}
          </Card>

          <Card
            title="Messages"
            action={
              <ActionPopup
                leadId={lead.id}
                title="Rédiger un message"
                submitLabel="Enregistrer le message"
                action={addLeadMessage}
                triggerLabel="Rédiger"
                triggerIcon="plus"
                triggerClass="btn ghost"
                intro={
                  <p className="notice" style={{ marginBottom: 14 }}>
                    Destinataire : {lead.email}. Ce message sera journalisé localement, pas envoyé.
                  </p>
                }
              >
                <div className="form-grid">
                  <div className="form-field full">
                    <label htmlFor="msg2-subject">Objet *</label>
                    <input id="msg2-subject" name="subject" required />
                  </div>
                  <div className="form-field full">
                    <label htmlFor="msg2-body">Message *</label>
                    <textarea id="msg2-body" name="body" rows={4} required />
                  </div>
                </div>
              </ActionPopup>
            }
          >
            {messages.length === 0 ? (
              <Empty>Aucun message enregistré.</Empty>
            ) : (
              messages.map((m, i) => (
                <div className="list-row" key={i}>
                  <span className="kpi-icon">
                    <Ico name="mail" sm />
                  </span>
                  <div className="grow">
                    <strong>{m.subject}</strong>
                    <p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>
                      {m.body}
                    </p>
                    <p className="tiny muted">
                      {dateFmt(m.date)} · {m.direction === 'entrant' ? 'Message entrant du site' : 'Journal local'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </Card>

          <Card
            title="Propriétés favorites"
            action={
              <ActionPopup
                leadId={lead.id}
                title="Propriétés favorites"
                submitLabel="Enregistrer"
                action={setLeadFavorites}
                triggerLabel="Gérer"
                triggerIcon="heart"
                triggerClass="btn ghost"
              >
                {properties.length === 0 ? (
                  <Empty>Aucun bien disponible.</Empty>
                ) : (
                  properties.map((p) => (
                    <label className="list-row" key={p.id}>
                      <input className="check" type="checkbox" name="favorite" value={p.id} defaultChecked={favoriteIds.includes(p.id)} />
                      <span className="thumb">
                        <Ico name="building" />
                      </span>
                      <span className="grow">
                        <strong>{p.address}</strong>
                        <span className="small muted" style={{ display: 'block' }}>
                          {money(p.price, currency)} · {p.city}
                        </span>
                      </span>
                    </label>
                  ))
                )}
              </ActionPopup>
            }
          >
            {favorites.length === 0 ? (
              <Empty>Aucun favori.</Empty>
            ) : (
              favorites.map((p) => (
                <Link className="list-row link-row" href={`/properties/${p.id}`} key={p.id}>
                  <span className="thumb">
                    <Ico name="building" />
                  </span>
                  <div className="grow">
                    <strong>{p.address}</strong>
                    <div className="muted small">
                      {money(p.price, currency)} · {p.city}
                    </div>
                  </div>
                  <Ico name="chevron" sm />
                </Link>
              ))
            )}
          </Card>

          <LeadMls leadId={lead.id} />
        </div>

        <div className="stack" style={{ alignContent: 'start' }}>
          <Card title="Suivi commercial">
            <div className="form-grid">
              <div className="form-field">
                <label>Étape</label>
                <StageSelect id={lead.id} stage={lead.stage} name={lead.name} />
              </div>
              <div className="form-field">
                <label>Température</label>
                <TempSelect id={lead.id} temperature={lead.temperature} name={lead.name} />
              </div>
            </div>
            <div className="notice" style={{ marginTop: 14 }}>
              <Ico name="spark" sm /> {recommend(lead.stage)}
            </div>
            <div style={{ marginTop: 12 }}>
              <Link className="btn block" href={`/assistant?lead=${lead.id}`}>
                <Ico name="spark" />
                Analyser avec l’IA
              </Link>
            </div>
          </Card>

          <Card
            title="Tâches"
            action={
              <ActionPopup
                leadId={lead.id}
                title="Nouvelle tâche"
                submitLabel="Enregistrer"
                action={addTask}
                triggerLabel="Ajouter"
                triggerIcon="plus"
                triggerClass="btn ghost"
              >
                <div className="form-grid">
                  <div className="form-field">
                    <label htmlFor="tk-title">Titre *</label>
                    <input id="tk-title" name="title" required />
                  </div>
                  <div className="form-field">
                    <label htmlFor="tk-lead">Prospect</label>
                    <select id="tk-lead" name="lead_id" defaultValue={lead.id}>
                      <option value="">— Aucun —</option>
                      {allLeads.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="tk-due">Échéance *</label>
                    <input id="tk-due" name="due" type="date" defaultValue={todayKey()} required />
                  </div>
                  <div className="form-field">
                    <label htmlFor="tk-priority">Priorité</label>
                    <select id="tk-priority" name="priority" defaultValue="Moyenne">
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="tk-status">Statut</label>
                    <select id="tk-status" name="status" defaultValue="À faire">
                      {TASK_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </ActionPopup>
            }
          >
            {tasks.length === 0 ? (
              <Empty>Aucune tâche liée.</Empty>
            ) : (
              tasks.map((t) => (
                <div className="list-row" key={t.id}>
                  <TaskCheck id={t.id} done={t.done} label={`Terminer ${t.title}`} />
                  <div className="grow">
                    <Link href={`/tasks/${t.id}/edit`} className={`strong ${t.done ? 'done' : ''}`}>
                      {t.title}
                    </Link>
                    <div className="small muted">
                      {lead.name} · {t.due ? dateFmt(t.due) : 'sans échéance'}
                    </div>
                  </div>
                  <StatusBadge value={t.done ? 'Terminée' : t.priority} />
                </div>
              ))
            )}
          </Card>

          <Card title="Historique">
            {history.length === 0 ? (
              <Empty>Aucune activité enregistrée.</Empty>
            ) : (
              <div className="timeline">
                {history.map((h, i) => (
                  <div key={i}>
                    <strong>{h.text}</strong>
                    <div className="tiny muted">{h.at ? `${dateFmt(h.at)} · ` : ''}Activité CRM</div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <ConfirmForm
            action={deleteLead}
            fields={{ id: lead.id }}
            title="Supprimer ce prospect ?"
            text={`La fiche de ${lead.name}, ses demandes, ses notes et ses messages seront supprimés. Cette action est définitive.`}
            confirmLabel="Supprimer le prospect"
            className="btn danger block"
          >
            Supprimer le prospect
          </ConfirmForm>
        </div>
      </div>
    </AppShell>
  );
}
