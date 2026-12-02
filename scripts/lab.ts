/**
 * Laboratório do Desafio 10: `pnpm lab`.
 *
 * Sobe, só em 127.0.0.1, duas cópias locais do OWASP Juice Shop v19.2.1 (aplicação de treino deliberadamente
 * vulnerável, licença MIT), a versão original ("antes", porta 3001) e a versão com as nossas correções
 * ("depois", porta 3002, imagem construída de lab/Dockerfile.corrigido sobre o mesmo digest). Roda contra as
 * duas o mesmo teste de cada falha (reprodução e regressão) e grava docs/laboratorio-resultados.md.
 *
 * Sai com 1 se alguma falha não se reproduzir no "antes" (o teste não estaria testando nada) ou se continuar
 * explorável no "depois", ou se um caminho legítimo quebrar no "depois".
 *
 * Nunca aponta para outro host: as URLs são fixas em 127.0.0.1. Contas e chaves são descartáveis e só existem
 * nos contêineres locais e em lab/.segredos (fora do git).
 *
 * Opções: --sem-docker (só testa, com os contêineres já no ar), --manter (não derruba os contêineres no fim).
 */
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign as rsaSign } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LAB = join(ROOT, 'lab');
const SEGREDOS = join(LAB, '.segredos');
const IMAGEM_ANTES =
  'bkimminich/juice-shop@sha256:b3450d951d98b607805b21a4b9b4da7451b334c804ad93a79fcee490b3a7c5ad';
const IMAGEM_DEPOIS = 'pegafraude-lab:corrigido';
const ALVOS = {
  antes: { nome: 'pf-lab-antes', url: 'http://127.0.0.1:3001', porta: 3001 },
  depois: { nome: 'pf-lab-depois', url: 'http://127.0.0.1:3002', porta: 3002 },
} as const;
type Versao = keyof typeof ALVOS;

const args = new Set(process.argv.slice(2));
const docker = (...a: string[]) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// ---------- preparação ----------

/** Par de chaves RSA novo e descartável para a versão corrigida (F4); nunca é commitado. */
function garantirChaves() {
  mkdirSync(SEGREDOS, { recursive: true });
  const priv = join(SEGREDOS, 'jwt.key');
  const pub = join(SEGREDOS, 'jwt.pub');
  if (!existsSync(priv) || !existsSync(pub)) {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    writeFileSync(priv, privateKey);
    writeFileSync(pub, publicKey);
  }
  // O contêiner roda como o usuário 65532: precisa ler os arquivos montados (somente leitura, só no laboratório).
  chmodSync(SEGREDOS, 0o755);
  chmodSync(priv, 0o644);
  chmodSync(pub, 0o644);
  return { priv: readFileSync(priv, 'utf8') };
}

/** A chave privada publicada no código do Juice Shop, lida da própria imagem original (não fica neste repo). */
function chavePublicada(): string {
  const src = docker(
    'run', '--rm', '--network', 'none', '--entrypoint', '/nodejs/bin/node', IMAGEM_ANTES, '-e',
    "process.stdout.write(require('fs').readFileSync('/juice-shop/lib/insecurity.ts','utf8'))",
  );
  const m = /'(-----BEGIN RSA PRIVATE KEY-----[^']+)'/.exec(src);
  if (!m) throw new Error('não achei a chave publicada na imagem original');
  return m[1]!.replace(/\\r\\n/g, '\n');
}

function subir(v: Versao) {
  const a = ALVOS[v];
  try {
    docker('rm', '-f', a.nome);
  } catch {
    /* não existia */
  }
  const comum = ['run', '-d', '--name', a.nome, '-p', `127.0.0.1:${a.porta}:3000`];
  if (v === 'antes') docker(...comum, IMAGEM_ANTES);
  else
    docker(
      ...comum,
      '-v', `${SEGREDOS}:/segredos:ro`,
      '-e', 'JUICE_JWT_PRIVATE_KEY_FILE=/segredos/jwt.key',
      '-e', 'JUICE_JWT_PUBLIC_KEY_FILE=/segredos/jwt.pub',
      IMAGEM_DEPOIS,
    );
}

async function esperar(v: Versao) {
  const url = `${ALVOS[v].url}/rest/admin/application-version`;
  for (let i = 0; i < 90; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${v}: o Juice Shop não respondeu em 90 s`);
}

// ---------- JWT ----------

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
function assinar(payload: object, chave: string) {
  const corpo = `${b64({ typ: 'JWT', alg: 'RS256' })}.${b64(payload)}`;
  return `${corpo}.${rsaSign('sha256', Buffer.from(corpo), chave).toString('base64url')}`;
}
const semAssinatura = (payload: object) => `${b64({ typ: 'JWT', alg: 'none' })}.${b64(payload)}.`;
const agora = () => Math.floor(Date.now() / 1000);
const admin = { status: 'success', data: { id: 1, email: 'admin@juice-sh.op', role: 'admin' } };

// ---------- testes ----------

type Caso = {
  falha: 'F1' | 'F2' | 'F3' | 'F4' | 'controle';
  teste: string;
  /** true = o ataque funcionou (vulnerável) / o caminho legítimo quebrou. */
  explorado: boolean;
  evidencia: string;
  tipo: 'ataque' | 'legitimo';
};

async function req(base: string, path: string, init: RequestInit & { token?: string } = {}) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  const r = await fetch(base + path, { ...init, headers });
  const texto = await r.text();
  let json: any = null;
  try {
    json = JSON.parse(texto);
  } catch {
    /* HTML de erro */
  }
  return { status: r.status, json };
}

async function testar(v: Versao, chaveAtual: string, chaveVazada: string): Promise<Caso[]> {
  const base = ALVOS[v].url;
  const casos: Caso[] = [];
  const senha = 'Lab-descartavel-123';
  const email = `lab-${v}-${Date.now()}@juice-sh.op`;

  // Conta descartável, só neste contêiner.
  await req(base, '/api/Users', {
    method: 'POST',
    body: JSON.stringify({ email, password: senha, passwordRepeat: senha, securityQuestion: { id: 1 }, securityAnswer: 'lab' }),
  });
  const login = await req(base, '/rest/user/login', { method: 'POST', body: JSON.stringify({ email, password: senha }) });
  const token: string | undefined = login.json?.authentication?.token;
  const bid: number | undefined = login.json?.authentication?.bid;
  casos.push({
    falha: 'controle', tipo: 'legitimo', teste: 'Login legítimo com e-mail e senha',
    explorado: !token, evidencia: `HTTP ${login.status}${token ? ', token emitido' : ''}`,
  });
  if (!token || bid === undefined) return casos;

  // F1: cesta de outra pessoa (IDOR).
  const propria = await req(base, `/rest/basket/${bid}`, { token });
  casos.push({
    falha: 'F1', tipo: 'legitimo', teste: 'Dono abre a própria cesta',
    explorado: propria.status !== 200, evidencia: `HTTP ${propria.status}`,
  });
  const alheia = await req(base, '/rest/basket/1', { token });
  const donoAlheio = alheia.json?.data?.UserId;
  casos.push({
    falha: 'F1', tipo: 'ataque', teste: 'Usuário comum abre /rest/basket/1 (cesta do admin)',
    explorado: alheia.status === 200 && donoAlheio !== undefined && donoAlheio !== propria.json?.data?.UserId,
    evidencia: `HTTP ${alheia.status}${donoAlheio !== undefined ? `, cesta do UserId ${donoAlheio}` : ''}`,
  });

  // F2: SQL injection no login.
  const sqli = await req(base, '/rest/user/login', {
    method: 'POST', body: JSON.stringify({ email: "' OR 1=1--", password: 'qualquer' }),
  });
  casos.push({
    falha: 'F2', tipo: 'ataque', teste: "Login com e-mail `' OR 1=1--`",
    explorado: sqli.status === 200 && !!sqli.json?.authentication?.token,
    evidencia: `HTTP ${sqli.status}${sqli.json?.authentication?.umail ? `, entrou como ${sqli.json.authentication.umail}` : ''}`,
  });
  const sqliEmail = await req(base, '/rest/user/login', {
    method: 'POST', body: JSON.stringify({ email: "admin@juice-sh.op'--", password: 'qualquer' }),
  });
  casos.push({
    falha: 'F2', tipo: 'ataque', teste: "Login com e-mail `admin@juice-sh.op'--` (comenta a senha)",
    explorado: sqliEmail.status === 200 && !!sqliEmail.json?.authentication?.token,
    evidencia: `HTTP ${sqliEmail.status}`,
  });

  // F3: sessão. Prazo do token emitido, token sem assinatura (alg none) e token vencido assinado com a chave
  // verdadeira do servidor.
  const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
  const prazoMin = typeof claims.exp === 'number' && typeof claims.iat === 'number' ? (claims.exp - claims.iat) / 60 : null;
  casos.push({
    falha: 'F3', tipo: 'ataque', teste: 'Token emitido no login tem prazo de validade (`exp`) de no máximo 6 h',
    explorado: prazoMin === null || prazoMin > 360,
    evidencia: prazoMin === null ? 'sem `exp`: o token nunca vence' : `vence em ${prazoMin} min`,
  });
  const none = await req(base, '/api/Users', { token: semAssinatura({ ...admin, iat: agora() }) });
  casos.push({
    falha: 'F3', tipo: 'ataque', teste: 'Token de admin sem assinatura (`alg: none`) em /api/Users',
    explorado: none.status === 200, evidencia: `HTTP ${none.status}`,
  });
  const vencido = await req(base, '/api/Users', {
    token: assinar({ ...admin, iat: agora() - 90_000, exp: agora() - 3600 }, chaveAtual),
  });
  casos.push({
    falha: 'F3', tipo: 'ataque', teste: 'Token vencido há 1 h, com assinatura válida, em /api/Users',
    explorado: vencido.status === 200, evidencia: `HTTP ${vencido.status}`,
  });
  const valido = await req(base, '/api/Users', { token });
  casos.push({
    falha: 'F3', tipo: 'legitimo', teste: 'Token legítimo do login em rota autenticada',
    explorado: valido.status !== 200, evidencia: `HTTP ${valido.status}`,
  });

  // F4: segredo exposto. Token de admin forjado com a chave privada que está publicada no código.
  const forjado = await req(base, '/api/Users', {
    token: assinar({ ...admin, iat: agora(), exp: agora() + 3600 }, chaveVazada),
  });
  casos.push({
    falha: 'F4', tipo: 'ataque', teste: 'Token de admin assinado com a chave privada publicada no código-fonte',
    explorado: forjado.status === 200, evidencia: `HTTP ${forjado.status}`,
  });

  return casos;
}

// ---------- relatório ----------

function versaoCodigo() {
  const git = (...a: string[]) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
  const patches = readdirSync(join(LAB, 'patches'))
    .filter((f) => f.endsWith('.patch'))
    .sort()
    .map((f) => ({ f, sha: createHash('sha256').update(readFileSync(join(LAB, 'patches', f))).digest('hex').slice(0, 12) }));
  let imagemDepois = '?';
  try {
    imagemDepois = docker('image', 'inspect', IMAGEM_DEPOIS, '--format', '{{.Id}}').trim();
  } catch {
    /* sem imagem */
  }
  return { commit: git('rev-parse', '--short', 'HEAD'), sujo: git('status', '--porcelain', 'lab', 'scripts/lab.ts') !== '', patches, imagemDepois };
}

function relatorio(res: Record<Versao, Caso[]>, ok: boolean) {
  const v = versaoCodigo();
  const linhas: string[] = [];
  linhas.push('# Laboratório: resultados antes e depois', '');
  linhas.push(`Gerado por \`pnpm lab\` em ${new Date().toISOString()}. Não edite à mão.`, '');
  linhas.push('## Versão examinada', '');
  linhas.push(`- Aplicação de treino: OWASP Juice Shop **v19.2.1** (MIT), commit \`8d112d6\`, imagem \`${IMAGEM_ANTES}\`.`);
  linhas.push(`- Versão corrigida: imagem local \`${IMAGEM_DEPOIS}\` (\`${v.imagemDepois.slice(0, 19)}\`), de \`lab/Dockerfile.corrigido\` sobre o mesmo digest.`);
  linhas.push(`- Patches: ${v.patches.map((p) => `\`${p.f}\` (sha256 \`${p.sha}\`)`).join(', ')}.`);
  linhas.push(`- PegaFraude: commit \`${v.commit}\`${v.sujo ? ' (com alterações locais em lab/ ou scripts/lab.ts)' : ''}.`);
  linhas.push(`- Alvos: \`${ALVOS.antes.url}\` (antes) e \`${ALVOS.depois.url}\` (depois), só na máquina local.`, '');
  linhas.push('## Resultados', '');
  linhas.push('| Falha | Teste | Tipo | Antes | Depois |', '|---|---|---|---|---|');
  const marca = (c: Caso | undefined) =>
    !c ? 'não rodou' : c.tipo === 'ataque' ? `${c.explorado ? '🔴 explorável' : '🟢 bloqueado'} (${c.evidencia})` : `${c.explorado ? '🔴 quebrou' : '🟢 funciona'} (${c.evidencia})`;
  for (const c of res.antes) {
    const d = res.depois.find((x) => x.teste === c.teste);
    linhas.push(`| ${c.falha} | ${c.teste} | ${c.tipo === 'ataque' ? 'ataque' : 'uso legítimo'} | ${marca(c)} | ${marca(d)} |`);
  }
  linhas.push('');
  linhas.push(
    ok
      ? '**Resultado: OK.** Todo ataque marcado como falha se reproduz no "antes" e é bloqueado no "depois"; os usos legítimos continuam funcionando.'
      : '**Resultado: FALHOU.** Veja as linhas acima.',
  );
  linhas.push('', 'O token vencido já era recusado no "antes": ele entra como teste de regressão da F3, para a correção não afrouxar a expiração.', '');
  writeFileSync(join(ROOT, 'docs', 'laboratorio-resultados.md'), linhas.join('\n'));
}

// ---------- principal ----------

async function main() {
  const { priv } = garantirChaves();
  const vazada = chavePublicada();
  if (!args.has('--sem-docker')) {
    if (!existsSync(join(LAB, 'Dockerfile.corrigido'))) throw new Error('lab/Dockerfile.corrigido não encontrado');
    console.log('construindo a imagem corrigida…');
    execFileSync('docker', ['build', '-q', '-f', join(LAB, 'Dockerfile.corrigido'), '-t', IMAGEM_DEPOIS, LAB], { stdio: 'inherit' });
    subir('antes');
    subir('depois');
  }
  await Promise.all([esperar('antes'), esperar('depois')]);

  const res: Record<Versao, Caso[]> = {
    antes: await testar('antes', vazada, vazada),
    depois: await testar('depois', priv, vazada),
  };

  const problemas: string[] = [];
  for (const c of res.antes) {
    const d = res.depois.find((x) => x.teste === c.teste);
    const esperadoAntes = !(c.falha === 'F3' && c.teste.startsWith('Token vencido'));
    if (c.tipo === 'ataque' && esperadoAntes && !c.explorado) problemas.push(`antes: "${c.teste}" não se reproduziu`);
    if (c.tipo === 'legitimo' && c.explorado) problemas.push(`antes: "${c.teste}" quebrou`);
    if (!d) problemas.push(`depois: "${c.teste}" não rodou`);
    else if (d.explorado) problemas.push(`depois: "${c.teste}" ${d.tipo === 'ataque' ? 'continua explorável' : 'quebrou'}`);
  }
  const ok = problemas.length === 0;
  relatorio(res, ok);
  for (const v of ['antes', 'depois'] as const)
    for (const c of res[v]) console.log(`${v.padEnd(6)} ${c.falha.padEnd(8)} ${c.explorado ? 'X' : '.'} ${c.teste} (${c.evidencia})`);
  console.log(ok ? '\nlab: OK, relatório em docs/laboratorio-resultados.md' : `\nlab: FALHOU\n- ${problemas.join('\n- ')}`);

  if (!args.has('--manter') && !args.has('--sem-docker'))
    for (const a of Object.values(ALVOS))
      try {
        docker('rm', '-f', a.nome);
      } catch {
        /* já saiu */
      }
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error('lab:', e instanceof Error ? e.message : e);
  process.exit(1);
});
