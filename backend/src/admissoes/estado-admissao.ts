// Status da admissao e do documento (contrato 2.1 e 2.2). Lista fechada: espelha os CHECK da migration.
export const STATUS_ADMISSAO = [
  'AGUARDANDO_CANDIDATO',
  'EM_CONFERENCIA',
  'COMPLETA',
  'EXPORTADA',
  'CANCELADA',
] as const;
export type StatusAdmissao = (typeof STATUS_ADMISSAO)[number];

export const STATUS_DOCUMENTO = [
  'PENDENTE',
  'ENVIADO',
  'APROVADO',
  'ILEGIVEL',
] as const;
export type StatusDocumento = (typeof STATUS_DOCUMENTO)[number];

export type DocumentoResumo = { obrigatorio: boolean; status: StatusDocumento };

export type EntradaEstado = {
  atual: StatusAdmissao;
  dadosPreenchidos: boolean;
  documentos: DocumentoResumo[];
};

export const ESTADOS_FINAIS: readonly StatusAdmissao[] = [
  'COMPLETA',
  'EXPORTADA',
  'CANCELADA',
];

// Admissao que ainda vive (indicador de "abertas"). Derivado dos finais para nao divergir deles.
export const ESTADOS_ABERTOS: readonly StatusAdmissao[] =
  STATUS_ADMISSAO.filter((status) => !ESTADOS_FINAIS.includes(status));

// Funcao pura: recalcula o estado a partir dos dados e dos documentos obrigatorios.
// Estados finais (ESTADOS_FINAIS) nao mudam aqui. Modelo sem obrigatorio conta como "todos" (every vazio = true).
export function calcularStatus(entrada: EntradaEstado): StatusAdmissao {
  const { atual, dadosPreenchidos, documentos } = entrada;
  if (ESTADOS_FINAIS.includes(atual)) return atual;
  if (!dadosPreenchidos) return 'AGUARDANDO_CANDIDATO';
  const obrigatorios = documentos.filter((d) => d.obrigatorio);
  if (obrigatorios.every((d) => d.status === 'APROVADO')) return 'COMPLETA';
  const todosEnviados = obrigatorios.every(
    (d) => d.status === 'ENVIADO' || d.status === 'APROVADO',
  );
  return todosEnviados ? 'EM_CONFERENCIA' : 'AGUARDANDO_CANDIDATO';
}
