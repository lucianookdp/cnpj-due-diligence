import type { BatchCheck, Company, Graph, GraphDelta, TokenResponse, WatchlistEntry } from "./types";

const TOKEN_KEY = "radar_cnpj_demo_token";
const WATCH_KEY = "radar_cnpj_demo_watchlist";
const BATCH_KEY = "radar_cnpj_demo_batches";
const FIRST = "12345678000195";
const SECOND = "11222333000181";
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const read = <T>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; }
  catch { return fallback; }
};
const save = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

export class ApiRequestError extends Error {
  status: number;
  constructor(status: number, detail: string) { super(detail); this.status = status; }
}
export function getToken() { return localStorage.getItem(TOKEN_KEY); }
export function setToken(token: string) { localStorage.setItem(TOKEN_KEY, token); }
export function clearToken() { localStorage.removeItem(TOKEN_KEY); }

function company(cnpj: string, expectedActivity?: string): Company {
  const safer = cnpj === FIRST;
  const name = safer ? "COMÉRCIO EXEMPLO DEMONSTRAÇÃO LTDA" : "EMPRESA ALERTA DEMONSTRAÇÃO LTDA";
  const partnerName = safer ? "Ana Exemplo" : "Carlos Demonstração";
  return {
    id: cnpj, cnpj, razao_social: name, nome_fantasia: safer ? "Loja Exemplo" : "Loja Alerta",
    situacao_cadastral: safer ? "ATIVA" : "INAPTA", situacao_cadastral_data: "2024-01-01",
    data_abertura: safer ? "2018-05-10" : "2025-09-15", capital_social: safer ? "150000.00" : "1000.00",
    natureza_juridica_codigo: "2062", natureza_juridica_descricao: "Sociedade Empresária Limitada",
    porte: "ME", cnae_principal_codigo: "4781400", cnae_principal_descricao: "Comércio varejista",
    cnaes_secundarios: [], logradouro: "Rua de Demonstração", numero: "100",
    complemento: null, bairro: "Centro", municipio: "São Paulo", uf: "SP", cep: "01000000",
    partners: [{ nome: partnerName, cpf_masked: "***.***.***-**", faixa_etaria: "31 a 40 anos",
      qualificacao: "Sócio administrador", restrictive_list_matches: [] }],
    source_provider: "DADOS FICTÍCIOS — DEMONSTRAÇÃO", source_collected_at: now(),
    restrictive_list_matches: [],
    risk_score: { score: safer ? 12 : 78, rules_version: 1, results: [
      { rule_id: "status", label: "Situação cadastral", weight: safer ? 0 : 40, triggered: !safer,
        reason: safer ? "Empresa ativa no cenário fictício." : "Empresa inapta no cenário fictício." },
      { rule_id: "age", label: "Tempo de atividade", weight: safer ? 0 : 25, triggered: !safer,
        reason: safer ? "Mais de cinco anos no cenário fictício." : "Abertura recente no cenário fictício." },
      { rule_id: "activity", label: "Atividade declarada", weight: expectedActivity && !/comércio|varejo|loja/i.test(expectedActivity) ? 13 : 0,
        triggered: Boolean(expectedActivity && !/comércio|varejo|loja/i.test(expectedActivity)),
        reason: expectedActivity ? `Atividade esperada informada: ${expectedActivity}.` : null },
    ] },
  };
}
function ensureSample(cnpj: string) {
  if (cnpj !== FIRST && cnpj !== SECOND) throw new ApiRequestError(404, "Nesta demonstração, escolha um dos CNPJs fictícios de exemplo.");
}
export async function fetchCompany(cnpj: string, expectedActivityDescription?: string): Promise<Company> {
  ensureSample(cnpj);
  return company(cnpj, expectedActivityDescription);
}
export async function fetchGraph(cnpj: string): Promise<Graph> {
  ensureSample(cnpj);
  const root = company(cnpj);
  return {
    root_cnpj: cnpj,
    nodes: [
      { id: "company-" + cnpj, node_type: "company", label: root.nome_fantasia || root.razao_social,
        cnpj, situacao_cadastral: root.situacao_cadastral, faixa_etaria: null, shared_address_company_count: null },
      { id: "person-" + cnpj, node_type: "person", label: root.partners[0].nome,
        cnpj: null, situacao_cadastral: null, faixa_etaria: "31 a 40 anos", shared_address_company_count: null },
    ],
    edges: [{ id: "edge-" + cnpj, source: "person-" + cnpj, target: "company-" + cnpj, edge_type: "partnership", label: "Sócio" }],
    indicators: { shared_partner_person_ids: [], shared_address_keys: {} },
  };
}
export async function expandCompanyNode(companyId: string): Promise<GraphDelta> {
  const cnpj = companyId.replace("company-", "");
  return expandPersonNode("person-" + cnpj);
}
export async function expandPersonNode(personId: string): Promise<GraphDelta> {
  const cnpj = personId.replace("person-", "");
  const other = cnpj === FIRST ? SECOND : FIRST;
  return {
    nodes: [{ id: "company-" + other, node_type: "company", label: company(other).nome_fantasia || "Empresa",
      cnpj: other, situacao_cadastral: company(other).situacao_cadastral, faixa_etaria: null,
      shared_address_company_count: null }],
    edges: [{ id: "shared-" + cnpj, source: personId, target: "company-" + other,
      edge_type: "partnership", label: "Participação fictícia" }],
  };
}
export async function register(email: string, _password: string): Promise<TokenResponse> {
  return { access_token: "demo:" + email, token_type: "bearer" };
}
export const login = register;
export async function getWatchlist(): Promise<WatchlistEntry[]> { return read(WATCH_KEY, []); }
export async function addToWatchlist(cnpj: string, label?: string): Promise<WatchlistEntry> {
  ensureSample(cnpj);
  const list = read<WatchlistEntry[]>(WATCH_KEY, []);
  if (list.some(item => item.cnpj === cnpj)) throw new ApiRequestError(409, "CNPJ já está na carteira da demonstração.");
  const sample = company(cnpj);
  const entry: WatchlistEntry = { id: id(), cnpj, label: label || null, created_at: now(),
    razao_social: sample.razao_social, situacao_cadastral: sample.situacao_cadastral, recent_alerts: [] };
  list.unshift(entry); save(WATCH_KEY, list); return entry;
}
export async function removeFromWatchlist(entryId: string): Promise<void> {
  save(WATCH_KEY, read<WatchlistEntry[]>(WATCH_KEY, []).filter(item => item.id !== entryId));
}
export async function createBatchCheck(cnpjs: string[]): Promise<BatchCheck> {
  const batch: BatchCheck = { id: id(), status: "done", created_at: now(),
    items: cnpjs.map(cnpj => {
      const known = cnpj === FIRST || cnpj === SECOND;
      const data = known ? company(cnpj) : null;
      return { cnpj, status: known ? "done" as const : "not_found" as const,
        score: data?.risk_score.score ?? null, razao_social: data?.razao_social ?? null,
        situacao_cadastral: data?.situacao_cadastral ?? null,
        flags: data?.risk_score.results.filter(r => r.triggered).map(r => r.label) ?? [] };
    }) };
  save(BATCH_KEY, [batch, ...read<BatchCheck[]>(BATCH_KEY, [])]);
  return batch;
}
export async function getBatchCheck(batchId: string): Promise<BatchCheck> {
  const batch = read<BatchCheck[]>(BATCH_KEY, []).find(b => b.id === batchId);
  if (!batch) throw new ApiRequestError(404, "Checagem não encontrada.");
  return batch;
}
export async function listBatchChecks(): Promise<BatchCheck[]> { return read(BATCH_KEY, []); }
