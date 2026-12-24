'use client';

import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Ico } from '../lib/ui/icons';
import { Modal } from './modal';

/** Submit button that shows its form is being sent. */
export function SubmitButton({ children, icon, className = 'btn primary', pendingLabel, disabled = false }: { children: ReactNode; icon?: string; className?: string; pendingLabel?: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending}>
      {pending ? <span className="spinner" aria-hidden="true" /> : icon ? <Ico name={icon} /> : null}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

/** Thin moving line while a filter form loads its results. */
export function FormProgress() {
  const { pending } = useFormStatus();
  return <i className={`form-progress ${pending ? 'on' : ''}`} aria-hidden="true" />;
}

/** Button for a deletion: asks first, then submits the server action. */
export function ConfirmForm({ action, fields, title, text, confirmLabel, icon = 'trash', className, ariaLabel, disabled = false, children }: {
  action: (formData: FormData) => Promise<void>;
  fields: Record<string, string>;
  title: string; text: string; confirmLabel: string; icon?: string; className: string; ariaLabel?: string; disabled?: boolean; children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} aria-label={ariaLabel} title={ariaLabel} disabled={disabled} onClick={() => setOpen(true)}>
        <Ico name={icon} />
        {children}
      </button>
      {open ? (
        <Modal title={title} onClose={() => setOpen(false)}>
          <p className="muted">{text}</p>
          <form
            action={async (data) => {
              // Also closes when the action sends back to the same page.
              try { await action(data); } finally { setOpen(false); }
            }}
            className="modal-actions"
          >
            {Object.entries(fields).map(([name, value]) => (
              <input type="hidden" name={name} value={value} key={name} />
            ))}
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              Annuler
            </button>
            <SubmitButton icon={icon} className="btn destroy" pendingLabel="Suppression…">
              {confirmLabel}
            </SubmitButton>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

/**
 * Selector saved as soon as it changes. `value` is what the server holds: the
 * confirmation shows only once the server returns the new value, and the choice
 * goes back when the change was refused (read-only member, for example).
 */
export function AutoSelect({ action, fields, name, value, options, label, htmlId }: {
  action: (formData: FormData) => Promise<void>;
  fields: Record<string, string>; name: string; value: string; options: (string | { value: string; label: string })[]; label: string; htmlId?: string;
}) {
  const [chosen, setChosen] = useState(value);
  const [result, setResult] = useState<'' | 'saved' | 'refused'>('');
  const [pending, start] = useTransition();
  const asked = useRef<string | null>(null);

  useEffect(() => {
    if (pending) return;
    setChosen(value);
    if (asked.current === null) return;
    setResult(asked.current === value ? 'saved' : 'refused');
    asked.current = null;
  }, [pending, value]);

  useEffect(() => {
    if (result !== 'saved') return;
    const timer = setTimeout(() => setResult(''), 2500);
    return () => clearTimeout(timer);
  }, [result]);

  return (
    <div className="auto-select">
      <select
        id={htmlId}
        value={chosen}
        aria-label={label}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          const data = new FormData();
          for (const [key, field] of Object.entries(fields)) data.set(key, field);
          data.set(name, next);
          asked.current = next;
          setChosen(next);
          setResult('');
          start(() => action(data));
        }}
      >
        {options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span className={`auto-note ${pending ? 'on' : result ? `on ${result}` : ''}`} role="status">
        {pending ? 'Enregistrement…' : result === 'saved' ? 'Enregistré' : result === 'refused' ? 'Modification refusée' : ''}
      </span>
    </div>
  );
}

/** File field as a drop zone, with a preview of the chosen image. */
export function FileDrop({ name, accept, required = false, disabled = false, compact = false, label, hint }: { name: string; accept: string; required?: boolean; disabled?: boolean; compact?: boolean; label: string; hint: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; url: string; image: boolean } | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  // React empties the form after it is sent: the preview follows.
  useEffect(() => {
    const form = input.current?.form;
    const clear = () => setFile(null);
    form?.addEventListener('reset', clear);
    return () => form?.removeEventListener('reset', clear);
  }, []);

  return (
    <label className={`upload file-drop ${compact ? 'compact' : ''} ${over ? 'over' : ''}`} onDragEnter={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {file?.image ? <img src={file.url} alt="" /> : <span className="kpi-icon gold"><Ico name="image" /></span>}
      <strong className="truncate">{file ? file.name : label}</strong>
      <span className="small muted">{file ? 'Cliquez pour choisir un autre fichier' : hint}</span>
      <input
        ref={input}
        type="file"
        name={name}
        accept={accept}
        required={required}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          setFile(picked ? { name: picked.name, url: URL.createObjectURL(picked), image: picked.type.startsWith('image/') } : null);
        }}
      />
    </label>
  );
}
