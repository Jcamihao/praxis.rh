import { numeroDoDia } from '../../comum/datas';
import { contemDia } from './vigencias-salariais';
import type {
  AfastamentoSnapshot,
  CategoriaPagamento,
  PeriodoCompetencia,
} from './entrada';

export type ParteDoDia = 'EMPRESA' | 'INSS' | 'MATERNIDADE' | 'SEM_REMUNERACAO';
export type DiasPorParte = Record<ParteDoDia, number>;

// Auxilio-doenca e acidente: os 15 primeiros dias corridos do afastamento sao da empresa; do 16o, INSS.
export const DIAS_PAGOS_PELA_EMPRESA = 15;
// Doenca que volta ate 60 dias depois do fim do afastamento anterior pode ser prorrogacao (mesma causa).
export const DIAS_PRORROGACAO = 60;

const CATEGORIA_DA_ESPECIE: Readonly<Record<string, CategoriaPagamento>> = {
  AUXILIO_DOENCA: 'EMPRESA_15_DIAS',
  ACIDENTE_TRABALHO: 'EMPRESA_15_DIAS',
  MATERNIDADE: 'MATERNIDADE_EMPRESA',
  OUTRA: 'SEM_REMUNERACAO',
};

// Traduz a especie clinica (lida cifrada) para a categoria que a folha usa. Especie fora da lista = erro.
export function categoriaDaEspecie(especie: string): CategoriaPagamento {
  if (!Object.hasOwn(CATEGORIA_DA_ESPECIE, especie)) {
    throw new Error('especie de afastamento invalida');
  }
  return CATEGORIA_DA_ESPECIE[especie];
}

function parteDaCategoria(
  { categoria, inicio }: AfastamentoSnapshot,
  dia: string,
): ParteDoDia {
  switch (categoria) {
    case 'EMPRESA_15_DIAS':
      return numeroDoDia(dia) - numeroDoDia(inicio) < DIAS_PAGOS_PELA_EMPRESA
        ? 'EMPRESA'
        : 'INSS';
    case 'INSS':
      return 'INSS';
    case 'MATERNIDADE_EMPRESA':
      return 'MATERNIDADE';
    case 'SEM_REMUNERACAO':
      return 'SEM_REMUNERACAO';
    default:
      throw new Error('categoria de pagamento invalida');
  }
}

// Ordem fixa (inicio, fim, categoria): a mesma entrada gera o mesmo resultado, em qualquer ordem de chegada.
export function ordenarAfastamentos(
  lista: readonly AfastamentoSnapshot[],
): AfastamentoSnapshot[] {
  return [...lista].sort(
    (a, b) =>
      a.inicio.localeCompare(b.inicio) ||
      (a.fim ?? '').localeCompare(b.fim ?? '') ||
      a.categoria.localeCompare(b.categoria),
  );
}

// Parte do afastamento que cobre o dia; null quando nenhum afastamento cobre. Contagem corrida:
// o inicio e a data real do afastamento, mesmo que ela seja de outra competencia.
export function parteDoDia(
  dia: string,
  afastamentos: readonly AfastamentoSnapshot[],
): ParteDoDia | null {
  const cobrindo = ordenarAfastamentos(afastamentos).find(({ inicio, fim }) =>
    contemDia(inicio, fim, dia),
  );
  return cobrindo ? parteDaCategoria(cobrindo, dia) : null;
}

export function cindirMes(
  dias: readonly string[],
  afastamentos: readonly AfastamentoSnapshot[],
): DiasPorParte {
  const total: DiasPorParte = {
    EMPRESA: 0,
    INSS: 0,
    MATERNIDADE: 0,
    SEM_REMUNERACAO: 0,
  };
  for (const dia of dias) {
    const parte = parteDoDia(dia, afastamentos);
    if (parte) total[parte]++;
  }
  return total;
}

// Doenca (categoria EMPRESA_15_DIAS, que junta auxilio e acidente) iniciada no periodo e que vem
// ate 60 dias depois do fim de outra. Presumir a mesma causa e proibido: a folha pede confirmacao.
export function prorrogacaoSuspeita(
  lista: readonly AfastamentoSnapshot[],
  periodo: PeriodoCompetencia,
): boolean {
  const doencas = lista.filter((a) => a.categoria === 'EMPRESA_15_DIAS');
  return doencas.some(
    (depois) =>
      depois.inicio >= periodo.de &&
      depois.inicio <= periodo.ate &&
      doencas.some(
        (antes) =>
          antes !== depois &&
          antes.fim !== null &&
          antes.fim < depois.inicio &&
          numeroDoDia(depois.inicio) - numeroDoDia(antes.fim) <=
            DIAS_PRORROGACAO,
      ),
  );
}
