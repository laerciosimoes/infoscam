'use client';

import { useEffect, useRef, useState } from 'react';

type State = 'idle' | 'ok' | 'manual';

/**
 * Copies `text` to the clipboard. "Copiado" resets after 2 s. Without clipboard access, shows the
 * text selected in a read-only field so the user can copy it by hand.
 */
export function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [state, setState] = useState<State>('idle');
  const field = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => setState('idle'), [text]);
  useEffect(() => {
    if (state === 'manual') field.current?.select();
  }, [state]);

  const copy = async () => {
    clearTimeout(timer.current);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      setState('ok');
      timer.current = setTimeout(() => setState('idle'), 2000);
    } catch {
      setState('manual');
    }
  };

  return (
    <>
      <button type="button" onClick={() => void copy()}>
        {state === 'ok' ? 'Copiado' : label}
      </button>
      {state === 'manual' && (
        <span className="copy-manual">
          <span className="muted">Não consegui copiar sozinho: o texto está selecionado abaixo, copie com Ctrl+C (ou toque e segure).</span>
          <textarea ref={field} readOnly value={text} rows={Math.min(8, Math.max(1, Math.ceil(text.length / 40)))} onFocus={(e) => e.currentTarget.select()} />
        </span>
      )}
    </>
  );
}
