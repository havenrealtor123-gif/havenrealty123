'use client';

import { useEffect, useLayoutEffect, useOptimistic, useRef, useState, useTransition, type CSSProperties } from 'react';
import Link from 'next/link';
import { Avatar, StatusBadge } from '../../lib/ui/primitives';
import { Ico } from '../../lib/ui/icons';
import { money } from '../../lib/ui/format';
import { setLeadStage } from '../leads/actions';
import { STAGES } from '../leads/constants';

export type PipelineLead = { id: string; name: string; stage: string; budget: number; score: number; temperature: string };

type Move = { id: string; name: string; stage: string };

/**
 * The pipeline columns. A card moves by drag-and-drop or with its stage selector
 * (touch, keyboard). It changes column at once, then the server decides: when the
 * change is refused the card goes back and a message says so.
 */
export function KanbanBoard({ leads, currency }: { leads: PipelineLead[]; currency: string }) {
  const [shown, moveShown] = useOptimistic(leads, (current, move: Move) => current.map((l) => (l.id === move.id ? { ...l, stage: move.stage } : l)));
  const [pending, start] = useTransition();
  const [dragged, setDragged] = useState('');
  const [over, setOver] = useState('');
  const [note, setNote] = useState<{ text: string; refused: boolean } | null>(null);
  const asked = useRef<Move[]>([]);
  const board = useRef<HTMLDivElement>(null);
  const places = useRef(new Map<string, { x: number; y: number }>());

  const move = (id: string, stage: string) => {
    const lead = shown.find((l) => l.id === id);
    if (!lead || lead.stage === stage) return;
    const wanted = { id, name: lead.name, stage };
    asked.current = [...asked.current.filter((m) => m.id !== id), wanted];
    setNote(null);
    const data = new FormData();
    data.set('id', id);
    data.set('stage', stage);
    start(async () => {
      moveShown(wanted);
      try {
        await setLeadStage(data);
      } catch (error) {
        console.error(error); // the card goes back and the message below tells the agent
      }
    });
  };

  // Everything is answered: compare what was asked with what the server now holds.
  useEffect(() => {
    if (pending || !asked.current.length) return;
    const moves = asked.current;
    asked.current = [];
    const refused = moves.find((m) => leads.find((l) => l.id === m.id)?.stage !== m.stage);
    const last = refused ?? moves[moves.length - 1];
    setNote(refused ? { text: `${last.name} : déplacement refusé`, refused: true } : { text: `${last.name} : étape « ${last.stage} » enregistrée`, refused: false });
  }, [pending, leads]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), note.refused ? 6000 : 3000);
    return () => clearTimeout(timer);
  }, [note]);

  // Cards slide from their previous place to the new one.
  useLayoutEffect(() => {
    const el = board.current;
    if (!el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, { x: number; y: number }>();
    for (const card of el.querySelectorAll<HTMLElement>('[data-lead]')) {
      const box = card.getBoundingClientRect();
      const place = { x: box.left + el.scrollLeft, y: box.top + el.scrollTop + window.scrollY };
      const before = places.current.get(card.dataset.lead!);
      next.set(card.dataset.lead!, place);
      if (still || !before || (Math.abs(before.x - place.x) < 2 && Math.abs(before.y - place.y) < 2)) continue;
      card.animate([{ transform: `translate(${before.x - place.x}px, ${before.y - place.y}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    places.current = next;
  }, [shown]);

  return (
    <>
      <div className={`kanban ${dragged ? 'dragging' : ''}`} ref={board} role="group" aria-label="Étapes du pipeline" tabIndex={0}>
        {STAGES.map((stage, i) => {
          const column = shown.filter((l) => l.stage === stage);
          return (
            <section
              className={`kan-col ${over === stage ? 'over' : ''}`}
              key={stage}
              data-drop-stage={stage}
              aria-label={stage}
              style={{ '--stage': `var(--stage-${i + 1})` } as CSSProperties}
              onDragOver={(e) => {
                if (!dragged) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (over !== stage) setOver(stage);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver('');
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver('');
                setDragged('');
                if (dragged) move(dragged, stage);
              }}
            >
              <div className="kan-head">
                <strong>{stage}</strong>
                <span className="count">{column.length}</span>
                <span className="small muted kan-sum">{money(column.reduce((sum, l) => sum + (l.budget || 0), 0), currency)}</span>
              </div>
              {column.map((l) => (
                <article
                  className={`card kan-card ${dragged === l.id ? 'lifted' : ''}`}
                  key={l.id}
                  data-lead={l.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', l.id);
                    e.dataTransfer.effectAllowed = 'move';
                    // After the browser has taken its picture of the card.
                    requestAnimationFrame(() => setDragged(l.id));
                  }}
                  onDragEnd={() => {
                    setDragged('');
                    setOver('');
                  }}
                >
                  <Link className="inline kan-name" href={`/leads/${l.id}`} draggable={false}>
                    <Avatar name={l.name} />
                    <span className="grow strong">{l.name}</span>
                    <Ico name="chevron" sm />
                  </Link>
                  <div className="kan-budget">{money(l.budget, currency)}</div>
                  <div className="kan-meta">
                    <StatusBadge value={l.temperature} />
                    <span className="small muted">Score IA {l.score}</span>
                  </div>
                  <select value={l.stage} aria-label={`Déplacer ${l.name}`} onChange={(e) => move(l.id, e.target.value)}>
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </article>
              ))}
              <p className="kan-drop small">{column.length ? 'Déposer ici' : dragged ? 'Déposer ici' : 'Aucun lead à cette étape'}</p>
            </section>
          );
        })}
      </div>
      <div role="status">{note ? <p className={`toast ${note.refused ? 'refused' : ''}`}>{note.text}</p> : null}</div>
    </>
  );
}
