import { validWebhookUrl, type Incidente } from '@pegafraude/core';

export const ALERT_TIMEOUT_MS = 2000;

function publicBase(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : 'https://infoscam.vercel.app';
}

/** The webhook URL, only when it is a plain https URL (Discord/Slack style). */
export function alertWebhook(): string | null {
  return validWebhookUrl(process.env.INFOSCAM_ALERT_WEBHOOK ?? process.env.PEGAFRAUDE_ALERT_WEBHOOK);
}

/** Discord/Slack-compatible text. Masked data only: ids, rule, severity, counts, the ipHash prefix. */
export function alertText(inc: Incidente): string {
  return (
    `[ALERTA] InfoScam Sentinel: incidente ${inc.id} (${inc.severidade}) - ${inc.titulo}. ` +
    `Origem ${inc.ipHash.slice(0, 8)}…, ${inc.contagem} evento(s) registrado(s) desde ${inc.primeiroVisto}. ` +
    `Roteiro: ${publicBase()}${inc.runbook} · Painel: ${publicBase()}/sentinel`
  );
}

/**
 * POSTs {content} to INFOSCAM_ALERT_WEBHOOK with a 2 s timeout. Never throws.
 */
export async function sendAlert(inc: Incidente): Promise<void> {
  console.warn(`[sentinel] incidente ${inc.id} ${inc.severidade} ${inc.regra}${inc.simulado ? ' (simulado, sem alerta)' : ''}`);
  if (inc.simulado) return;
  const url = alertWebhook();
  if (!url) return;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: alertText(inc), text: alertText(inc) }),
      signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!res.ok) console.error(`[sentinel] alert webhook answered ${res.status}`);
  } catch (err) {
    console.error('[sentinel] alert webhook failed (ignored)', err instanceof Error ? err.name : 'error');
  }
}
