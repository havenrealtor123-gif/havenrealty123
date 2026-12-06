'use client';

import { useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { setLeadStage } from '../leads/actions';

/**
 * Wraps the kanban grid and wires up HTML5 drag-and-drop exactly like the
 * prototype (public/assets/js/app.js lines 103+):
 *
 * - Cards carry `draggable` + `data-drag-lead="{id}"`.
 * - Columns carry `data-drop-stage="{stage}"`.
 * - On dragover a column gets the `.over` class (dashed border via CSS).
 * - On drop the lead is moved to the new stage via the server action.
 *
 * The component listens on the board element (not `document`) so multiple
 * boards on a page (not a real case, but safer) don't interfere.
 */
export function KanbanBoard({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  const draggedId = useRef('');
  const router = useRouter();

  const onDragStart = (e: React.DragEvent) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-drag-lead]');
    if (!card) return;
    draggedId.current = card.dataset.dragLead!;
    e.dataTransfer.setData('text/plain', draggedId.current);
    e.dataTransfer.effectAllowed = 'move';
  };

  const onDragOver = (e: React.DragEvent) => {
    const col = (e.target as HTMLElement).closest<HTMLElement>('[data-drop-stage]');
    if (col && draggedId.current) {
      e.preventDefault();
      // Remove .over from other columns.
      col.closest('.kanban')?.querySelectorAll('.kan-col.over').forEach((el) => {
        if (el !== col) el.classList.remove('over');
      });
      col.classList.add('over');
    }
  };

  const onDrop = async (e: React.DragEvent) => {
    const col = (e.target as HTMLElement).closest<HTMLElement>('[data-drop-stage]');
    if (col && draggedId.current) {
      e.preventDefault();
      const stage = col.dataset.dropStage!;
      const id = draggedId.current;
      draggedId.current = '';
      col.closest('.kanban')?.querySelectorAll('.kan-col.over').forEach((el) => el.classList.remove('over'));

      // Submit via server action (same as StageMove's form).
      const fd = new FormData();
      fd.set('id', id);
      fd.set('stage', stage);
      await setLeadStage(fd);
      router.refresh();
    }
  };

  const onDragEnd = () => {
    draggedId.current = '';
    document.querySelectorAll('.kan-col.over').forEach((el) => el.classList.remove('over'));
  };

  return (
    <div
      className={className}
      style={style}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
    >
      {children}
    </div>
  );
}
