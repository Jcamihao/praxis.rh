import { numeroDoDia, somarDias } from '../../comum/datas';
import { type ParametroEmpresa } from './checklist';
import { PRAZO_PAGAMENTO_RESCISAO_DIAS } from './conferencia';
import { ehFimDeSemana } from './dia-util';

// Regras puras do desligamento assistido (DP fase 4, bloco H). Sem banco, sem relogio: o
// service monta os insumos (datas civis AAAA-MM-DD) e aqui so deriva e decide.

// O motivo e dado do DP (PESSOAS registra o fato, nao o motivo): enum fechado, vira CHECK no
// banco com esta mesma lista e dirige as orientacoes fixas abaixo.
export const MOTIVOS_DESLIGAMENTO = [
  'SEM_JUSTA_CAUSA',
  'JUSTA_CAUSA',
  'RESCISAO_INDIRETA',
  'PEDIDO_DEMISSAO',
  'RESCISAO_ACORDO',
  'CONTRATO_ENCERRADO',
  'APOSENTADORIA',
] as const;
export type MotivoDesligamento = (typeof MOTIVOS_DESLIGAMENTO)[number];

export const ESTADOS_DESLIGAMENTO = ['ABERTO', 'CONCLUIDO'] as const;
export type EstadoDesligamento = (typeof ESTADOS_DESLIGAMENTO)[number];

// CLT art. 477 par. 6o: verbas em ate 10 dias do desligamento, DIAS CORRIDOS -- o artigo nao
// exclui feriado nem fim de semana, e o prazo do H e o do G: mesma constante (fonte unica).
export function prazoPagamento(dataFato: string): string {
  return somarDias(dataFato, PRAZO_PAGAMENTO_RESCISAO_DIAS);
}

// Dia 1 do mes civil seguinte ao dia dado (o S-2299 mora no mes seguinte ao do fato).
export function inicioMesSeguinte(dia: string): string {
  const ano = Number(dia.slice(0, 4));
  const mes = Number(dia.slice(5, 7));
  return mes === 12
    ? `${ano + 1}-01-01`
    : `${ano}-${String(mes + 1).padStart(2, '0')}-01`;
}

// eSocial: o evento S-2299 vence no 7o dia UTIL do mes seguinte ao do fato. A contagem comeca
// no dia 1 do mes seguinte, que he candidato (dia util conta). Feriados nacionais e dias nao
// uteis do escritorio entram na lista que o service monta (feriadosDoPrazo).
export function setimoDiaUtilMesSeguinte(
  dataFato: string,
  feriados: readonly string[],
): string {
  const feriadosSet = new Set(feriados);
  let alvo = inicioMesSeguinte(dataFato);
  let restantes = 7;
  for (;;) {
    if (!ehFimDeSemana(alvo) && !feriadosSet.has(alvo)) {
      restantes -= 1;
      if (restantes === 0) return alvo;
    }
    alvo = somarDias(alvo, 1);
  }
}

// Distancia em dias do alvo S-2299 a partir do fato: o offset que a instanciacao do checklist
// usa (o motor B so conhece offset, nao conhece dia util).
export function offsetEsocialMesSeguinte(
  dataFato: string,
  feriados: readonly string[],
): number {
  return (
    numeroDoDia(setimoDiaUtilMesSeguinte(dataFato, feriados)) -
    numeroDoDia(dataFato)
  );
}

// Ordem de grandeza do offset do S-2299: override explicito da empresa > regra de dia util.
// O motor aplica o offsetsDias como substituto do template, entao o calculado entra na lacuna.
export function parametroComEsocial(
  parametro: ParametroEmpresa,
  dataFato: string,
  feriados: readonly string[],
): ParametroEmpresa {
  return {
    desativados: parametro.desativados,
    offsetsDias: {
      ESOCIAL_S2299: offsetEsocialMesSeguinte(dataFato, feriados),
      ...parametro.offsetsDias,
    },
  };
}

// O que a maquina de estados enxerga do processo (datas civis/ISO como vieram; ela so movimenta
// carimbo e estado, nunca mexe em pagoEm).
export type DadosProcesso = {
  estado: EstadoDesligamento;
  pagoEm: string | null;
  concluidoEm: string | null;
  concluidoPorId: string | null;
};

export type TransicaoDesligamento =
  | { tipo: 'mesmo' }
  | { tipo: 'proibida'; motivo: string }
  | { tipo: 'aplica'; dados: DadosProcesso };

// ABERTO -> CONCLUIDO exige pagamento registrado (a honestidade minima do "assistido": sem
// verba paga nao existe desligamento concluido). CONCLUIDO -> ABERTO so o ADMIN desfaz, no
// precedente do E (desfazer TRANSMITIDO). Mesmo estado he idempotencia, nao erro.
export function transicaoDesligamento(
  atual: DadosProcesso,
  para: EstadoDesligamento,
  papel: 'ADMIN' | 'ANALISTA',
  usuarioId: string,
  agoraIso: string,
): TransicaoDesligamento {
  if (atual.estado === para) return { tipo: 'mesmo' };
  if (para === 'CONCLUIDO') {
    if (atual.pagoEm === null)
      return { tipo: 'proibida', motivo: 'pagamento nao registrado' };
    return {
      tipo: 'aplica',
      dados: {
        estado: 'CONCLUIDO',
        pagoEm: atual.pagoEm,
        concluidoEm: agoraIso,
        concluidoPorId: usuarioId,
      },
    };
  }
  if (papel !== 'ADMIN')
    return { tipo: 'proibida', motivo: 'apenas ADMIN reabre' };
  return {
    tipo: 'aplica',
    dados: {
      estado: 'ABERTO',
      pagoEm: atual.pagoEm,
      concluidoEm: null,
      concluidoPorId: null,
    },
  };
}

// Conteudo FIXO versionado (revisivel sem mexer em schema): orientacoes por variante legal.
// Nunca valor monetario calculado -- dinheiro e da FOLHA; aqui he regra de direito conhecida,
// com a nota de que o programa (seguro-desemprego, saque-deposito) segue a regra vigente.
const FGTS_POR_MOTIVO: Record<MotivoDesligamento, readonly string[]> = {
  SEM_JUSTA_CAUSA: [
    'saque integral do FGTS + multa de 40%',
    'TRCT e chave de conectividade para saque',
  ],
  JUSTA_CAUSA: ['sem saque do FGTS', 'sem multa de 40%'],
  RESCISAO_INDIRETA: [
    'saque integral do FGTS + multa de 40%',
    'TRCT e chave de conectividade para saque',
  ],
  PEDIDO_DEMISSAO: [
    'saque-deposito apos 1 ano (regra do programa vigente)',
    'sem multa de 40%',
  ],
  RESCISAO_ACORDO: [
    'saque de ate 20% do saldo + multa de 20% (art. 484-A)',
    'aviso pago em ate 50%',
  ],
  CONTRATO_ENCERRADO: [
    'saque do FGTS ao termino do contrato',
    'sem multa de 40%',
  ],
  APOSENTADORIA: [
    'saque integral do FGTS',
    'TRCT; multa de 40% conforme decisao judicial',
  ],
};

const SEGURO_DEVIDO = new Set<MotivoDesligamento>([
  'SEM_JUSTA_CAUSA',
  'RESCISAO_INDIRETA',
  'CONTRATO_ENCERRADO',
]);

const AVISO_GERAL = [
  'contar o aviso do aviso pela tabela AvisoPrevio (PESSOAS e dona do calculo)',
] as const;

export type Orientacoes = {
  fgts: string[];
  seguroDesemprego: string[];
  aviso: string[];
};

export function orientacoesDoMotivo(
  motivo: MotivoDesligamento | null,
): Orientacoes {
  if (motivo === null) {
    return {
      fgts: ['informe o motivo para as orientacoes especificas'],
      seguroDesemprego: ['seguro-desemprego depende do motivo'],
      aviso: [...AVISO_GERAL],
    };
  }
  return {
    fgts: [...FGTS_POR_MOTIVO[motivo]],
    seguroDesemprego: [
      SEGURO_DEVIDO.has(motivo)
        ? 'seguro-desemprego: devido nesta variante (regra do programa vigente)'
        : 'seguro-desemprego: nao devido nesta variante',
    ],
    aviso: [...AVISO_GERAL],
  };
}
