export type LabSeveridade = 'Crítica' | 'Alta' | 'Média';

export interface LabFindingSpec {
  id: 'LAB-01' | 'LAB-02' | 'LAB-03' | 'LAB-04' | 'LAB-05' | 'LAB-06';
  titulo: string;
  cwe: string;
  asvs: string;
  cvss: number;
  severidade: LabSeveridade;
  componente: string;
  causaRaiz: string;
  impacto: string;
  remediacao: string;
  trechoVulneravel: string;
  trechoCorrigido: string;
}

export interface LabSingleExecutionResult {
  id: LabFindingSpec['id'];
  spec: LabFindingSpec;
  modo: 'vulnerable' | 'hardened';
  httpStatus: number;
  explorado: boolean;
  bloqueado: boolean;
  usoLegitimoPreservado: boolean;
  resumo: string;
  payloadEnviado: string;
  logs: BridgeLogEntry[];
  integridadeCadeia: boolean;
}

export interface LabSessionToken {
  jti: string;
  userId: string;
  role: 'investor' | 'admin';
  issuedAtMs: number;
  expiresAtMs: number;
  sig: string;
}

export interface BridgeOrder {
  orderId: string;
  investorId: string;
  asset: string;
  amount: number;
  status: 'pending' | 'settled';
}

export interface BridgeLogEntry {
  ts: string;
  action: string;
  detail: string;
  prevHash?: string;
  hash?: string;
}

export interface BridgeResponse<T = unknown> {
  status: number;
  ok: boolean;
  data?: T;
  error?: string;
  headers?: Record<string, string>;
}

export interface LedgerBridgeApp {
  readonly mode: 'vulnerable' | 'hardened';
  login(input: { email: string; password: string; ip: string; nowMs: number }): BridgeResponse<{ token: LabSessionToken; userId: string }>;
  logout(token: LabSessionToken): BridgeResponse<{ revoked: boolean }>;
  getWallet(token: LabSessionToken, investorId: string, nowMs: number): BridgeResponse<{ investorId: string; wallet: string; cpfMasked: string }>;
  updateWallet(token: LabSessionToken, investorId: string, newWallet: string, nowMs: number): BridgeResponse<{ investorId: string; wallet: string }>;
  searchOrders(token: LabSessionToken, query: string, nowMs: number): BridgeResponse<{ orders: BridgeOrder[] }>;
  mintSharesAdmin(
    token: LabSessionToken,
    input: { investorId: string; amount: number; mfaCode?: string },
    nowMs: number,
  ): BridgeResponse<{ txRef: string; minted: number }>;
  readLogs(): BridgeLogEntry[];
  verifyLogIntegrity(): boolean;
  exposedSecretsSnapshot(): { hardcodedSecretPresent: boolean; weakPasswordHashUsed: boolean };
}

export interface LabScenarioResult {
  spec: LabFindingSpec;
  antesVulneravel: {
    explorado: boolean;
    resumo: string;
  };
  depoisCorrigido: {
    bloqueado: boolean;
    usoLegitimoPreservado: boolean;
    resumo: string;
  };
}

export interface LabReport {
  geradoEm: string;
  alvo: string;
  totalFalhas: number;
  exploradasAntes: number;
  corrigidasDepois: number;
  regressaoAprovada: boolean;
  cenarios: LabScenarioResult[];
}
