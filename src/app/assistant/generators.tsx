'use client';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { Ico } from '../../lib/ui/icons';
import { Card, Empty } from '../../lib/ui/primitives';

export type ToolLead = { id: string; name: string; stage: string };
export type ToolProperty = { id: string; address: string };

type Attachment = { type: 'lead' | 'property'; id: string; label: string };

/**
 * One streaming exchange against the real assistant endpoint. Reuses the exact
 * SSE contract of the chat (POST /api/assistant → `text` / `error` frames), but
 * with a single crafted prompt and one attachment, so each generator card is
 * backed by the real Claude model reading the tenant's real data.
 */
function useStream() {
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);

  const generate = useCallback(async (prompt: string, attachment?: Attachment) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError('');
    setOutput('');

    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: prompt }],
          attachments: attachment ? [attachment] : [],
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? 'L’assistant n’a pas pu répondre.');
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
          let event: { type: string; text?: string; message?: string };
          try {
            event = JSON.parse(line.slice(6));
          } catch {
            continue;
          }
          if (event.type === 'text') setOutput((o) => o + (event.text ?? ''));
          else if (event.type === 'error') setError(event.message ?? 'Erreur inconnue.');
        }
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setError('Connexion interrompue. Réessayez.');
      }
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }, []);

  return { output, busy, error, generate };
}

/** The empty text is a hint, an error is an error, the rest is the answer. */
const outputClass = (error: string, output: string) => `ai-output ${error ? 'failed' : output ? '' : 'waiting'}`;

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" className="btn ghost" disabled={!text} onClick={copy}>
      <Ico name="copy" /> {copied ? 'Copié' : 'Copier'}
    </button>
  );
}

/** Résumé de prospect — AI summary + recommended next action from real data. */
function LeadSummaryCard({ configured, leads }: { configured: boolean; leads: ToolLead[] }) {
  const [leadId, setLeadId] = useState(leads[0]?.id ?? '');
  const { output, busy, error, generate } = useStream();
  const selected = leads.find((l) => l.id === leadId);

  const analyze = () => {
    if (!selected || !configured) return;
    void generate(
      'Résume ce prospect en 3 à 4 phrases à partir de ses données réelles (étape du pipeline, coordonnées, source, historique d’activité). ' +
        'Termine par une ligne commençant par « Prochaine action recommandée : ». N’invente aucune donnée.',
      { type: 'lead', id: selected.id, label: selected.name },
    );
  };

  return (
    <Card title="Résumé de prospect">
      {leads.length === 0 ? (
        <Empty>Ajoutez un prospect pour commencer.</Empty>
      ) : (
        <>
          <div className="form-field">
            <label htmlFor="ai-sum-lead">Choisir un prospect</label>
            <select id="ai-sum-lead" value={leadId} onChange={(e) => setLeadId(e.target.value)}>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div className={outputClass(error, output)} aria-live="polite" aria-busy={busy}>
            {error
              ? error
              : output ||
                (busy
                  ? 'Analyse en cours…'
                  : selected
                    ? `${selected.name} · ${selected.stage}\nCliquez sur « Analyser » pour un résumé du prospect et la prochaine action.`
                    : 'Sélectionnez un prospect.')}
          </div>
          <div className="ai-tool-actions">
            <button type="button" className="btn primary" disabled={!configured || busy || !selected} aria-busy={busy} onClick={analyze}>
              <Ico name="spark" /> {busy ? 'Analyse…' : 'Analyser'}
            </button>
            {selected ? (
              <Link className="btn ghost" href={`/tasks/new?lead=${selected.id}`}>
                <Ico name="plus" /> Créer une tâche
              </Link>
            ) : null}
          </div>
        </>
      )}
    </Card>
  );
}

/** Générateur de description immobilière — real AI, real property data. */
function DescriptionGenerator({ configured, properties }: { configured: boolean; properties: ToolProperty[] }) {
  const [propId, setPropId] = useState(properties[0]?.id ?? '');
  const [tone, setTone] = useState('Premium');
  const { output, busy, error, generate } = useStream();
  const prop = properties.find((p) => p.id === propId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prop || !configured) return;
    void generate(
      `Rédige une annonce immobilière au ton ${tone} pour le bien joint. Donne d’abord un titre accrocheur, ` +
        'puis une description de 4 à 6 phrases, en t’appuyant uniquement sur les informations réelles de sa fiche ' +
        '(surface, pièces, prix, localisation). N’invente aucune donnée.',
      { type: 'property', id: prop.id, label: prop.address },
    );
  };

  return (
    <Card title="Générateur de description immobilière">
      {properties.length === 0 ? (
        <Empty>Ajoutez un bien pour générer une description.</Empty>
      ) : (
        <>
          <form className="stack" onSubmit={submit}>
            <div className="form-field">
              <label htmlFor="ai-desc-prop">Propriété</label>
              <select id="ai-desc-prop" value={propId} onChange={(e) => setPropId(e.target.value)} required>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.address}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ai-desc-tone">Ton</label>
              <select id="ai-desc-tone" value={tone} onChange={(e) => setTone(e.target.value)}>
                {['Premium', 'Chaleureux', 'Concis'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn primary" disabled={!configured || busy || !prop} aria-busy={busy}>
              <Ico name="spark" /> {busy ? 'Génération…' : 'Générer la description'}
            </button>
          </form>
          <div className={outputClass(error, output)} aria-live="polite" aria-busy={busy}>{error ? error : output || 'La description apparaîtra ici.'}</div>
          <div className="ai-tool-actions">
            <CopyButton text={output} />
          </div>
        </>
      )}
    </Card>
  );
}

/** Générateur d'email — real AI drafts an email from the lead's real data. */
function EmailGenerator({ configured, leads }: { configured: boolean; leads: ToolLead[] }) {
  const [leadId, setLeadId] = useState(leads[0]?.id ?? '');
  const [purpose, setPurpose] = useState('Relance');
  const { output, busy, error, generate } = useStream();
  const lead = leads.find((l) => l.id === leadId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead || !configured) return;
    void generate(
      `Rédige un e-mail professionnel en français adressé au prospect joint. Objectif de l’e-mail : ${purpose}. ` +
        'Commence par une ligne « Objet : … », puis le corps du message, et signe « L’équipe ». ' +
        'Appuie-toi uniquement sur les données réelles de sa fiche, sans rien inventer.',
      { type: 'lead', id: lead.id, label: lead.name },
    );
  };

  return (
    <Card title="Générateur d’e-mail">
      {leads.length === 0 ? (
        <Empty>Ajoutez un prospect pour rédiger un e-mail.</Empty>
      ) : (
        <>
          <form className="stack" onSubmit={submit}>
            <div className="form-field">
              <label htmlFor="ai-mail-lead">Destinataire</label>
              <select id="ai-mail-lead" value={leadId} onChange={(e) => setLeadId(e.target.value)} required>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ai-mail-purpose">Objectif</label>
              <select id="ai-mail-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                {['Relance', 'Confirmation de visite', 'Remerciement', 'Nouvelle sélection'].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn primary" disabled={!configured || busy || !lead} aria-busy={busy}>
              <Ico name="spark" /> {busy ? 'Génération…' : 'Générer l’e-mail'}
            </button>
          </form>
          <div className={outputClass(error, output)} aria-live="polite" aria-busy={busy}>{error ? error : output || 'Votre brouillon apparaîtra ici.'}</div>
          <div className="ai-tool-actions">
            <CopyButton text={output} />
          </div>
        </>
      )}
    </Card>
  );
}

/**
 * The three interactive AI cards (Résumé, Description, Email), rendered as grid
 * siblings next to the server-rendered Lead Score card.
 */
export function AssistantTools({
  configured,
  leads,
  properties,
}: {
  configured: boolean;
  leads: ToolLead[];
  properties: ToolProperty[];
}) {
  return (
    <>
      <LeadSummaryCard configured={configured} leads={leads} />
      <DescriptionGenerator configured={configured} properties={properties} />
      <EmailGenerator configured={configured} leads={leads} />
    </>
  );
}
