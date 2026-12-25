'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type Question = { title: string; text: string; label: string; answer: (yes: boolean) => void };

/** Confirmation of a destructive action, in the Admin's own window: `if (!(await ask(…))) return;` */
export function useConfirm() {
  const [question, setQuestion] = useState<Question | null>(null);
  const ask = useCallback((title: string, text: string, label: string) => new Promise<boolean>((resolve) => {
    setQuestion({ title, text, label, answer: (yes) => { setQuestion(null); resolve(yes); } });
  }), []);
  return { ask, window: question ? <ConfirmWindow {...question} /> : null };
}

function ConfirmWindow({ title, text, label, answer }: Question) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.showModal();
    return () => before?.focus();
  }, []);
  return (
    <dialog ref={box} className="a-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); answer(false); }}>
      <div className="a-modal-head"><h2>{title}</h2></div>
      <div className="a-modal-body">
        <p className="muted">{text}</p>
        <div className="a-modal-foot">
          <button type="button" className="btn" onClick={() => answer(false)}>Annuler</button>
          <button type="button" className="btn destroy" onClick={() => answer(true)}>{label}</button>
        </div>
      </div>
    </dialog>
  );
}
