'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmForm } from '../../components/form-controls';
import { Ico } from '../../lib/ui/icons';

export type PickerItem = { type: 'lead' | 'property'; id: string; label: string; hint: string };

type Proposal = {
  id: string;
  action: string;
  input: unknown;
  summary: string;
  state: 'pending' | 'running' | 'done' | 'failed' | 'ignored';
  result?: string;
};

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tools?: string[];
  proposals?: Proposal[];
  rating?: 'up' | 'down';
  error?: string;
  engine?: 'direct' | 'model';
  model?: string;
};

const SHORTCUTS: { label: string; prompt: string }[] = [
  { label: 'Analyser mon dashboard', prompt: 'Analyse mon dashboard : les chiffres clés et ce qui mérite mon attention.' },
  { label: 'Organiser ma journée', prompt: 'Que dois-je faire aujourd’hui en priorité ? Classe par ordre d’urgence.' },
  { label: 'Préparer une relance', prompt: 'Quels leads n’ont pas été relancés depuis plus de 7 jours ? Propose une relance pour le plus prioritaire.' },
  { label: 'Résumer un lead', prompt: 'Résume l’historique du lead joint et indique la prochaine action à mener.' },
  { label: 'Générer une description', prompt: 'Génère un titre accrocheur et une description complète pour le bien joint, en utilisant uniquement les données de sa fiche.' },
  { label: 'Rédiger un e-mail', prompt: 'Rédige un e-mail de relance professionnel pour le lead joint, avec un objet.' },
  { label: 'Analyser mes performances', prompt: 'Analyse mes performances : taux de conversion, meilleurs canaux d’acquisition et évolution des demandes.' },
];

const SUGGESTIONS = [
  'Combien de leads ai-je dans chaque étape du pipeline ?',
  'Quelles propriétés sont actuellement publiées ?',
  'Quels rendez-vous sont prévus cette semaine ?',
  'Quelle est la valeur totale de mon portefeuille ?',
  'Quelles sont mes tâches en retard ?',
];

const TOOL_LABELS: Record<string, string> = {
  get_dashboard_statistics: 'lecture des statistiques',
  search_leads: 'recherche de leads',
  get_lead_details: 'lecture d’une fiche lead',
  search_properties: 'recherche de biens',
  get_property_details: 'lecture d’une fiche bien',
  get_tasks: 'lecture des tâches',
  get_calendar_events: 'lecture du calendrier',
  get_inquiries: 'lecture des demandes',
  get_reports: 'calcul des rapports',
  get_team_members: 'lecture de l’équipe',
};

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

// --- Rendu Markdown minimal (gras, code, titres, listes, tableaux) ----------

function inline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('**')) {
      nodes.push(<strong key={`${keyPrefix}-b${i}`}>{token.slice(2, -2)}</strong>);
    } else {
      nodes.push(
        <code key={`${keyPrefix}-c${i}`}>{token.slice(1, -1)}</code>,
      );
    }
    last = match.index + token.length;
    i += 1;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  const isTableRow = (line: string) => line.trim().startsWith('|') && line.trim().endsWith('|');
  const splitRow = (line: string) =>
    line
      .trim()
      .slice(1, -1)
      .split('|')
      .map((c) => c.trim());

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    if (isTableRow(line)) {
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        const cells = splitRow(lines[i]);
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i += 1;
      }
      const [head, ...body] = rows;
      blocks.push(
        <div key={`k${key++}`} className="ai-table">
          <table>
            <thead>
              <tr>
                {head.map((c, n) => (
                  <th key={n}>
                    {inline(c, `h${key}-${n}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, r) => (
                <tr key={r}>
                  {row.map((c, n) => (
                    <td key={n}>
                      {inline(c, `d${key}-${r}-${n}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(
        <p key={`k${key++}`} className="ai-title">
          {inline(heading[2], `t${key}`)}
        </p>,
      );
      i += 1;
      continue;
    }

    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const items: string[] = [];
      const ordered = /^\s*\d+\.\s+/.test(line);
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        i += 1;
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(
        <List key={`k${key++}`}>
          {items.map((item, n) => (
            <li key={n}>{inline(item, `l${key}-${n}`)}</li>
          ))}
        </List>,
      );
      continue;
    }

    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !isTableRow(lines[i]) &&
      !/^#{1,4}\s/.test(lines[i]) &&
      !/^\s*([-*]|\d+\.)\s+/.test(lines[i])
    ) {
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`k${key++}`} className="ai-said">
        {inline(paragraph.join('\n'), `p${key}`)}
      </p>,
    );
  }

  return <>{blocks}</>;
}

// --- Composant principal ----------------------------------------------------

export function AssistantChat({
  userId,
  canEdit,
  configured,
  leads,
  properties,
  preset,
}: {
  userId: string;
  canEdit: boolean;
  configured: boolean;
  leads: PickerItem[];
  properties: PickerItem[];
  preset: PickerItem[];
}) {
  const storageKey = `haven-assistant-${userId}`;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [attached, setAttached] = useState<PickerItem[]>(preset);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);

  // Conversation history is kept in the browser only: no transcript table, and
  // nothing about this tenant leaves the session.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) setMessages(JSON.parse(raw) as Message[]);
    } catch {
      // Corrupted or unavailable storage: start from an empty conversation.
    }
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages.slice(-60)));
    } catch {
      // Quota or private mode: the conversation simply isn't persisted.
    }
  }, [messages, storageKey, loaded]);

  useEffect(() => {
    // Only the conversation scrolls, never the page.
    if (messages.length) log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy]);

  const transcript = useCallback(
    (list: Message[]) => list.map((m) => ({ role: m.role, content: m.content })).filter((m) => m.content.trim() !== ''),
    [],
  );

  /** Run one exchange: POST the transcript, consume the SSE stream. */
  const run = useCallback(
    async (history: Message[], attachments: PickerItem[]) => {
      const controller = new AbortController();
      abort.current = controller;
      setBusy(true);

      const replyId = uid();
      setMessages([...history, { id: replyId, role: 'assistant', content: '', tools: [], proposals: [] }]);

      const patch = (update: (m: Message) => Message) =>
        setMessages((old) => old.map((m) => (m.id === replyId ? update(m) : m)));

      try {
        const response = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: transcript(history),
            attachments: attachments.map((a) => ({ type: a.type, id: a.id, label: a.label })),
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          const data = (await response.json().catch(() => ({}))) as { error?: string };
          patch((m) => ({ ...m, error: data.error ?? 'L’assistant n’a pas pu répondre.' }));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            const line = frame.split('\n').find((l) => l.startsWith('data: '));
            if (!line) continue;
            let event: {
              type: string;
              text?: string;
              name?: string;
              message?: string;
              id?: string;
              action?: string;
              input?: unknown;
              summary?: string;
              engine?: 'direct' | 'model';
              model?: string;
            };
            try {
              event = JSON.parse(line.slice(6));
            } catch {
              continue;
            }
            if (event.type === 'meta') {
              patch((m) => ({ ...m, engine: event.engine, model: event.model }));
            } else if (event.type === 'text') {
              patch((m) => ({ ...m, content: m.content + (event.text ?? '') }));
            } else if (event.type === 'tool') {
              patch((m) => ({ ...m, tools: [...(m.tools ?? []), event.name ?? ''] }));
            } else if (event.type === 'proposal') {
              patch((m) => ({
                ...m,
                proposals: [
                  ...(m.proposals ?? []),
                  {
                    id: event.id ?? uid(),
                    action: event.action ?? '',
                    input: event.input,
                    summary: event.summary ?? '',
                    state: 'pending',
                  },
                ],
              }));
            } else if (event.type === 'error') {
              patch((m) => ({ ...m, error: event.message ?? 'Erreur inconnue.' }));
            }
          }
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          patch((m) => ({ ...m, error: 'Connexion interrompue. Réessayez.' }));
        }
      } finally {
        abort.current = null;
        setBusy(false);
        // Drop an answer that stayed completely empty (immediate stop).
        setMessages((old) =>
          old.filter((m) => m.id !== replyId || m.content.trim() !== '' || m.error || (m.proposals ?? []).length > 0),
        );
      }
    },
    [transcript],
  );

  const send = useCallback(
    (text: string) => {
      const value = text.trim();
      if (!value || busy || !configured) return;
      const history = [...messages, { id: uid(), role: 'user' as const, content: value }];
      setMessages(history);
      setInput('');
      void run(history, attached);
    },
    [attached, busy, configured, messages, run],
  );

  const regenerate = useCallback(() => {
    if (busy) return;
    const lastUser = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUser === -1) return;
    const cut = messages.length - lastUser;
    void run(messages.slice(0, cut), attached);
  }, [attached, busy, messages, run]);

  const stop = useCallback(() => abort.current?.abort(), []);

  const clear = useCallback(() => {
    if (busy) stop();
    setMessages([]);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Nothing to clean up if storage is unavailable.
    }
  }, [busy, stop, storageKey]);

  const copy = useCallback(async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(message.id);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied(null);
    }
  }, []);

  const rate = useCallback((id: string, value: 'up' | 'down') => {
    setMessages((old) => old.map((m) => (m.id === id ? { ...m, rating: m.rating === value ? undefined : value } : m)));
  }, []);

  /** Confirm a proposed action: this is the only call that writes. */
  const confirm = useCallback(async (messageId: string, proposal: Proposal) => {
    const update = (changes: Partial<Proposal>) =>
      setMessages((old) =>
        old.map((m) =>
          m.id === messageId
            ? { ...m, proposals: (m.proposals ?? []).map((p) => (p.id === proposal.id ? { ...p, ...changes } : p)) }
            : m,
        ),
      );

    update({ state: 'running' });
    try {
      const response = await fetch('/api/assistant/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: proposal.action, input: proposal.input }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      update({
        state: data.ok ? 'done' : 'failed',
        result: data.message ?? (data.ok ? 'Action exécutée.' : 'L’action a échoué.'),
      });
    } catch {
      update({ state: 'failed', result: 'Action impossible : connexion interrompue.' });
    }
  }, []);

  const ignore = useCallback((messageId: string, proposalId: string) => {
    setMessages((old) =>
      old.map((m) =>
        m.id === messageId
          ? {
              ...m,
              proposals: (m.proposals ?? []).map((p) =>
                p.id === proposalId ? { ...p, state: 'ignored', result: 'Action ignorée, rien n’a été modifié.' } : p,
              ),
            }
          : m,
      ),
    );
  }, []);

  const pickerItems = useMemo(() => [...leads, ...properties], [leads, properties]);

  const attach = (value: string) => {
    if (!value) return;
    const item = pickerItems.find((p) => `${p.type}:${p.id}` === value);
    if (!item) return;
    setAttached((old) => (old.some((a) => a.type === item.type && a.id === item.id) ? old : [...old, item]));
  };

  const off = busy || !configured;

  return (
    <section className="ai-chat">
      <div className="ai-shortcuts">
        {SHORTCUTS.map((s) => (
          <button key={s.label} type="button" className="ai-chip" disabled={off} onClick={() => send(s.prompt)}>
            {s.label}
          </button>
        ))}
      </div>

      {/* Conversation */}
      <div className="haven-ai-log" ref={log} tabIndex={0} role="log" aria-label="Conversation avec l’assistant">
        {messages.length === 0 ? (
          <div className="ai-start">
            <span className="kpi-icon gold">
              <Ico name="spark" />
            </span>
            <p>
              Posez une question sur vos leads, vos biens, vos tâches ou vos rendez-vous. L’assistant lit vos données
              réelles et n’invente aucun chiffre.
            </p>
            <ul>
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button type="button" className="ai-suggestion" disabled={off} onClick={() => send(s)}>
                    <span>{s}</span>
                    <Ico name="arrow" sm />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`ai-message ${m.role}`}>
              <div className="haven-ai-bubble">
                <div className="ai-who">
                  <strong>{m.role === 'user' ? 'Vous' : 'Assistant'}</strong>
                  {m.role === 'assistant' && m.engine ? (
                    <span className={`badge ${m.engine === 'direct' ? 'green' : 'purple'}`}>
                      {m.engine === 'direct' ? 'Réponse directe · sans IA' : `IA · ${m.model ?? 'Claude'}`}
                    </span>
                  ) : null}
                </div>

                {(m.tools ?? []).length > 0 ? (
                  <div className="ai-sources">
                    Données consultées : {[...new Set(m.tools)].map((t) => TOOL_LABELS[t] ?? t).join(', ')}
                  </div>
                ) : null}

                {m.role === 'user' ? <div className="ai-said">{m.content}</div> : <Markdown text={m.content} />}

                {(m.proposals ?? []).map((p) => (
                  <div key={p.id} className="ai-proposal">
                    <strong>Action à confirmer</strong>
                    <p>{p.summary}</p>
                    {p.state === 'pending' ? (
                      canEdit ? (
                        <div className="inline">
                          <button type="button" className="btn primary" onClick={() => void confirm(m.id, p)}>
                            <Ico name="check" sm />
                            Confirmer
                          </button>
                          <button type="button" className="btn" onClick={() => ignore(m.id, p.id)}>
                            Ignorer
                          </button>
                        </div>
                      ) : (
                        <div className="small">Votre rôle (lecteur) ne permet pas d’exécuter cette action.</div>
                      )
                    ) : (
                      <div className={`ai-result ${p.state}`} role="status">
                        {p.state === 'running' ? 'Exécution…' : p.result}
                      </div>
                    )}
                  </div>
                ))}

                {m.error ? (
                  <p className="form-msg error" role="alert">
                    {m.error}
                  </p>
                ) : null}

                {m.role === 'assistant' && m.content.trim() !== '' ? (
                  <div className="ai-actions">
                    <button type="button" onClick={() => void copy(m)}>
                      <Ico name={copied === m.id ? 'check' : 'copy'} sm />
                      {copied === m.id ? 'Copié' : 'Copier'}
                    </button>
                    <button type="button" disabled={busy} onClick={regenerate}>
                      Régénérer
                    </button>
                    <button type="button" aria-pressed={m.rating === 'up'} onClick={() => rate(m.id, 'up')}>
                      Utile
                    </button>
                    <button type="button" aria-pressed={m.rating === 'down'} onClick={() => rate(m.id, 'down')}>
                      À revoir
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ))
        )}
        {busy ? (
          <p aria-live="polite" className="ai-thinking">
            <i />
            <i />
            <i />
            <span>L’assistant réfléchit…</span>
          </p>
        ) : null}
      </div>

      {/* Saisie */}
      <form
        className="ai-composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        {attached.length ? (
          <div className="ai-attached">
            {attached.map((a) => (
              <span key={`${a.type}:${a.id}`} className="ai-attachment">
                <Ico name={a.type === 'lead' ? 'user' : 'building'} sm />
                {a.type === 'lead' ? 'Lead' : 'Bien'} · {a.label}
                <button
                  type="button"
                  aria-label={`Retirer ${a.label}`}
                  onClick={() => setAttached((old) => old.filter((x) => !(x.type === a.type && x.id === a.id)))}
                >
                  <Ico name="x" sm />
                </button>
              </span>
            ))}
          </div>
        ) : null}
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={2}
          placeholder={configured ? 'Posez votre question… (Entrée pour envoyer)' : 'Assistant non configuré'}
          aria-label="Votre question"
          disabled={!configured}
        />
        <div className="ai-bar">
          <select
            id="haven-ai-attach"
            aria-label="Joindre un lead ou un bien"
            value=""
            onChange={(e) => attach(e.target.value)}
          >
            <option value="">Joindre un lead ou un bien…</option>
            <optgroup label="Leads">
              {leads.map((l) => (
                <option key={`lead:${l.id}`} value={`lead:${l.id}`}>
                  {l.label} — {l.hint}
                </option>
              ))}
            </optgroup>
            <optgroup label="Biens">
              {properties.map((p) => (
                <option key={`property:${p.id}`} value={`property:${p.id}`}>
                  {p.label} — {p.hint}
                </option>
              ))}
            </optgroup>
          </select>
          {busy ? (
            <button type="button" className="btn" onClick={stop}>
              <Ico name="x" />
              Arrêter
            </button>
          ) : (
            <button type="submit" className="btn primary" disabled={!configured || input.trim() === ''}>
              <Ico name="send" />
              Envoyer
            </button>
          )}
        </div>
      </form>
      <div className="ai-foot">
        <p className="small muted">
          Les réponses s’appuient sur vos données Haven. Aucune donnée n’est modifiée sans votre confirmation, et aucun
          e-mail ni SMS n’est envoyé depuis Haven. La conversation reste dans ce navigateur.
        </p>
        {messages.length > 0 ? (
          <ConfirmForm
            action={async () => clear()}
            fields={{}}
            title="Supprimer la conversation ?"
            text="Elle sera effacée de ce navigateur. Vos données Haven ne changent pas."
            confirmLabel="Supprimer"
            className="btn ghost danger"
          >
            Supprimer la conversation
          </ConfirmForm>
        ) : null}
      </div>
    </section>
  );
}
