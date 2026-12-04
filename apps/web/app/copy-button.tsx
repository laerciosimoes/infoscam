'use client';

import { useEffect, useRef, useState } from 'react';

type State = 'idle' | 'ok' | 'manual';

function legacyExecCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.top = '-9999px';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    el.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Copies `text` to the clipboard. "Copiado" resets after 2 s. Falls back to `execCommand`
 * and finally displays a pre-selected read-only field when clipboard access is blocked.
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
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setState('ok');
        timer.current = setTimeout(() => setState('idle'), 2000);
        return;
      }
      if (legacyExecCopy(text)) {
        setState('ok');
        timer.current = setTimeout(() => setState('idle'), 2000);
        return;
      }
      setState('manual');
    } catch {
      if (legacyExecCopy(text)) {
        setState('ok');
        timer.current = setTimeout(() => setState('idle'), 2000);
        return;
      }
      setState('manual');
    }
  };

  return (
    <>
      <button type="button" onClick={() => void copy()}>
        {state === 'ok' ? 'Copiado' : state === 'manual' ? 'Selecionado abaixo' : label}
      </button>
      <span className="sr-only" aria-live="polite">
        {state === 'ok' ? 'Texto copiado para a área de transferência.' : state === 'manual' ? 'Texto selecionado abaixo para cópia manual.' : ''}
      </span>
      {state === 'manual' && (
        <span className="copy-manual">
          <span className="muted">Não consegui copiar sozinho: o texto está selecionado abaixo, copie com Ctrl+C (ou toque e segure).</span>
          <textarea
            ref={field}
            readOnly
            value={text}
            rows={Math.min(8, Math.max(1, Math.ceil(text.length / 40)))}
            onFocus={(e) => e.currentTarget.select()}
          />
        </span>
      )}
    </>
  );
}
