import Link from 'next/link';
import { LinaPose } from './lina-pose';

export default function NotFound() {
  return (
    <div className="stage-narrow">
      <div className="page-head">
        <p className="module-tag">Página não encontrada · 404</p>
        <h1>Este endereço não existe no InfoScam</h1>
      </div>

      <div className="card lina with-pose atencao">
        <LinaPose pose="pensando" />
        <div>
          <p className="lina-lead-title">
            Não encontramos nenhuma página neste endereço. Se você clicou em um link enviado por terceiros, confira
            o endereço oficial antes de continuar.
          </p>
          <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.92rem' }}>
            Você pode voltar para o verificador de canais ou consultar o registro oficial assinado.
          </p>
          <div className="row" style={{ marginTop: 14 }}>
            <Link href="/verificar" className="button-link primary">
              Ir para Verificar
            </Link>
            <Link href="/oficial" className="button-link">
              Ver registro oficial
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
