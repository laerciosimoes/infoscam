import type { Metadata } from 'next';
import Link from 'next/link';
import { deriveBrand, formatDataComunicado, PINNED_MIN_VERSION, sealPath, sealText, verifyRegistry } from '@infoscam/core';
import { getSignedRegistry } from '@/lib/registry';
import { CopyButton } from '../copy-button';

export const metadata: Metadata = { title: 'InfoScam Trust · Comunicados oficiais' };
export const dynamic = 'force-dynamic';

export default function ComunicadosPage() {
  const check = verifyRegistry(getSignedRegistry(), new Date(), { minVersion: PINNED_MIN_VERSION });
  const reg = check.ok ? check.payload : undefined;
  const empresa = reg ? deriveBrand(reg).displayName : '';
  return (
    <>
      <p className="module-tag">InfoScam Trust · Antes de confiar</p>
      <h1>Comunicados oficiais</h1>
      <p className="muted">
        Estes são os comunicados publicados no registro assinado da <strong>Aurora Investimentos</strong> (instituição
        fictícia da demonstração). Cada um tem um selo com o número <span className="mono">IS-C-…</span>. Para conferir
        um comunicado que você recebeu, abra <Link href="/verificar">Verificar um comunicado</Link> e cole o número.
      </p>
      <p className="card">
        <strong>Uma imagem de selo, sozinha, não prova nada.</strong> Só vale a conferência do número no InfoScam: o texto
        que aparece lá é o oficial. Se o número não aparecer na consulta: este número não consta no registro consultado.
        Confirme pelo canal oficial.
      </p>
      {!reg ? (
        <p className="card">
          <span className="chip pending">NÃO FOI POSSÍVEL CONFIRMAR</span> O registro oficial não pôde ser confirmado agora,
          então nenhum comunicado é mostrado como oficial.
        </p>
      ) : reg.comunicados.length === 0 ? (
        <p className="card">
          Nenhum comunicado consta no registro consultado agora. Confirme pelo canal oficial.
        </p>
      ) : (
        reg.comunicados.map((c) => (
          <article className="card" key={c.id}>
            <div className="row">
              <span className="chip OFICIAL">OFICIAL</span>
              <span className="muted">{formatDataComunicado(c.data)}</span>
            </div>
            <h2 className="card-title" style={{ marginTop: 8 }}>{c.titulo}</h2>
            <p>{c.resumo}</p>
            <p className="muted" style={{ fontSize: '0.9rem' }}>
              Origem: registro oficial assinado da Aurora Investimentos (demo fictícia) · Publicado em: {c.canal}
            </p>
            <div className="seal">
              <span className="seal-label">Selo</span>
              <span className="mono">{c.id}</span>
              <span>
                Confira em infoscam…<Link href={sealPath(c.id)}>{sealPath(c.id)}</Link>
              </span>
              <CopyButton text={sealText(c, empresa)} label="Copiar texto do selo" />
            </div>
          </article>
        ))
      )}
      <p className="muted">
        Teste com um número fora do registro: <Link href={sealPath('IS-C-2026-999')}>Verificar comunicado IS-C-2026-999</Link>
      </p>
    </>
  );
}
