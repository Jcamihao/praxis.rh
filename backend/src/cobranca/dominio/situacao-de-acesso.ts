import { testeEncerrado } from '../../teste/teste-encerrado';

export const DIAS_DE_AVISO = 2;
export const DIAS_ATE_BLOQUEIO = 5;

const FUSO_DO_CONTRATO = 'America/Sao_Paulo';
const MS_POR_DIA = 24 * 60 * 60 * 1000;

export type EntradaSituacaoDeAcesso = {
  testeAte: Date | null;
  faturaVencidaMaisAntigaEm: Date | null;
  assinaturaCanceladaAte: Date | null;
};

export type SituacaoDeAcesso = {
  acesso: 'LIBERADO' | 'AVISO' | 'SOMENTE_LEITURA' | 'BLOQUEADO';
  diasDeAtraso: number;
  motivo:
    | 'TESTE_ENCERRADO'
    | 'ASSINATURA_ATRASADA'
    | 'ASSINATURA_CANCELADA'
    | 'DADOS_INVALIDOS'
    | null;
};

const LIBERADO: SituacaoDeAcesso = {
  acesso: 'LIBERADO',
  diasDeAtraso: 0,
  motivo: null,
};

const BLOQUEADO_POR_DADOS_INVALIDOS: SituacaoDeAcesso = {
  acesso: 'BLOQUEADO',
  diasDeAtraso: 0,
  motivo: 'DADOS_INVALIDOS',
};

const formatadorDiaCivil = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO_DO_CONTRATO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Numero de dias desde 1970-01-01 do dia civil de SP em que o instante cai.
function diaCivilDoContrato(instante: Date): number {
  const partes = formatadorDiaCivil.formatToParts(instante);
  const valor = (tipo: string) =>
    Number(partes.find((p) => p.type === tipo)?.value);
  return Date.UTC(valor('year'), valor('month') - 1, valor('day')) / MS_POR_DIA;
}

export function situacaoDeAcesso(
  entrada: EntradaSituacaoDeAcesso,
  agora: Date,
): SituacaoDeAcesso {
  if (temDataInvalida(entrada, agora)) {
    return BLOQUEADO_POR_DADOS_INVALIDOS;
  }
  if (testeEncerrado(entrada.testeAte, agora)) {
    return { acesso: 'BLOQUEADO', diasDeAtraso: 0, motivo: 'TESTE_ENCERRADO' };
  }
  const situacaoDaFatura = situacaoPorFaturaVencida(
    entrada.faturaVencidaMaisAntigaEm,
    agora,
  );
  if (situacaoDaFatura !== null) {
    return situacaoDaFatura;
  }
  if (assinaturaJaCancelada(entrada.assinaturaCanceladaAte, agora)) {
    return {
      acesso: 'BLOQUEADO',
      diasDeAtraso: 0,
      motivo: 'ASSINATURA_CANCELADA',
    };
  }
  return LIBERADO;
}

function temDataInvalida(
  entrada: EntradaSituacaoDeAcesso,
  agora: Date,
): boolean {
  return [
    agora,
    entrada.testeAte,
    entrada.faturaVencidaMaisAntigaEm,
    entrada.assinaturaCanceladaAte,
  ].some((data) => data !== null && Number.isNaN(data.getTime()));
}

function situacaoPorFaturaVencida(
  vencimento: Date | null,
  agora: Date,
): SituacaoDeAcesso | null {
  if (vencimento === null) {
    return null;
  }
  const diasDeAtraso =
    diaCivilDoContrato(agora) - diaCivilDoContrato(vencimento);
  if (diasDeAtraso < 0) {
    return null;
  }
  return {
    acesso: acessoPorDiasDeAtraso(diasDeAtraso),
    diasDeAtraso,
    motivo: 'ASSINATURA_ATRASADA',
  };
}

function acessoPorDiasDeAtraso(dias: number): SituacaoDeAcesso['acesso'] {
  if (dias < DIAS_DE_AVISO) {
    return 'AVISO';
  }
  if (dias < DIAS_ATE_BLOQUEIO) {
    return 'SOMENTE_LEITURA';
  }
  return 'BLOQUEADO';
}

function assinaturaJaCancelada(
  canceladaAte: Date | null,
  agora: Date,
): boolean {
  return canceladaAte !== null && canceladaAte.getTime() <= agora.getTime();
}
