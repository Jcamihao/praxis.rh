/** Desligamento assistido do DP: tipos que a API devolve e regras de tela (rótulos, ações, nome do dossiê). Sem framework. */
export const MOTIVOS_DESLIGAMENTO = [
  { valor: 'SEM_JUSTA_CAUSA', rotulo: 'Sem justa causa' },
  { valor: 'JUSTA_CAUSA', rotulo: 'Justa causa' },
  { valor: 'RESCISAO_INDIRETA', rotulo: 'Rescisão indireta' },
  { valor: 'PEDIDO_DEMISSAO', rotulo: 'Pedido de demissão' },
  { valor: 'RESCISAO_ACORDO', rotulo: 'Rescisão por acordo' },
  { valor: 'CONTRATO_ENCERRADO', rotulo: 'Contrato encerrado' },
  { valor: 'APOSENTADORIA', rotulo: 'Aposentadoria' },
] as const;

export type MotivoDesligamento = (typeof MOTIVOS_DESLIGAMENTO)[number]['valor'];
export type EstadoDesligamento = 'ABERTO' | 'CONCLUIDO';

/** Linha do processo como o backend devolve. Campos extras (checklist, prazo S-2299, carimbos) são ignorados aqui. */
export type ProcessoDesligamento = {
  vinculoId: string;
  cargo: string;
  dataFato: string;
  estado: EstadoDesligamento;
  motivo: MotivoDesligamento | null;
  pagoEm: string | null;
  prazoPagamento: string;
  vencido: boolean;
  semMotivo: boolean;
};

export type PainelDesligamentos = {
  itens: ProcessoDesligamento[];
  truncado: boolean;
};

/** Orientações fixas por motivo. Sem valor em R$: dinheiro é da folha. */
export type OrientacoesDesligamento = {
  fgts: string[];
  seguroDesemprego: string[];
  aviso: string[];
};

export type DetalheDesligamento = ProcessoDesligamento & {
  orientacoes: OrientacoesDesligamento;
};

export type AcoesDesligamento = { concluir: boolean; reabrir: boolean };

const NOME_DE_ARQUIVO_SEGURO = /^[A-Za-z0-9._-]+$/;

export function motivoDoValor(valor: string): MotivoDesligamento | null {
  return (
    MOTIVOS_DESLIGAMENTO.find((motivo) => motivo.valor === valor)?.valor ?? null
  );
}

export function rotuloMotivo(motivo: MotivoDesligamento | null): string {
  if (motivo === null) return 'Sem motivo';
  return (
    MOTIVOS_DESLIGAMENTO.find((item) => item.valor === motivo)?.rotulo ??
    'Sem motivo'
  );
}

/** Concluir só com o processo aberto; reabrir só concluído e só ADMIN (o backend recusa o resto). */
export function acoesDoDesligamento(
  estado: EstadoDesligamento,
  ehAdmin: boolean,
): AcoesDesligamento {
  return {
    concluir: estado === 'ABERTO',
    reabrir: estado === 'CONCLUIDO' && ehAdmin,
  };
}

/** Nome do CSV vindo do cabeçalho; só aceita caracteres seguros, senão cai no padrão. */
export function nomeDoDossie(
  cabecalho: string | null,
  vinculoId: string,
): string {
  const nome = cabecalho?.match(/filename="([^"]+)"/)?.[1];
  return nome && NOME_DE_ARQUIVO_SEGURO.test(nome)
    ? nome
    : `dossie-${vinculoId}.csv`;
}
