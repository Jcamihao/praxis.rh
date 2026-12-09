import { numeroDoDia } from '../../comum/datas';
import { contemDia } from './vigencias-salariais';

export type AfastamentoFolha = {
  especie: string;
  inicio: string;
  fim: string | null;
};
export type ParteDoDia = 'EMPRESA' | 'INSS' | 'MATERNIDADE' | 'SEM_REMUNERACAO';
export type DiasPorParte = Record<ParteDoDia, number>;

// Auxilio-doenca e acidente: os 15 primeiros dias corridos do afastamento sao da empresa; do 16o, INSS.
export const DIAS_PAGOS_PELA_EMPRESA = 15;

function parteDaEspecie(
  { especie, inicio }: AfastamentoFolha,
  dia: string,
): ParteDoDia {
  switch (especie) {
    case 'AUXILIO_DOENCA':
    case 'ACIDENTE_TRABALHO':
      return numeroDoDia(dia) - numeroDoDia(inicio) < DIAS_PAGOS_PELA_EMPRESA
        ? 'EMPRESA'
        : 'INSS';
    case 'MATERNIDADE':
      return 'MATERNIDADE';
    case 'OUTRA':
      return 'SEM_REMUNERACAO';
    default:
      throw new Error('especie de afastamento invalida');
  }
}

// Parte do afastamento que cobre o dia; null quando nenhum afastamento cobre. Contagem corrida:
// o inicio e a data real do afastamento, mesmo que ela seja de outra competencia.
export function parteDoDia(
  dia: string,
  afastamentos: readonly AfastamentoFolha[],
): ParteDoDia | null {
  const cobrindo = afastamentos.find(({ inicio, fim }) =>
    contemDia(inicio, fim, dia),
  );
  return cobrindo ? parteDaEspecie(cobrindo, dia) : null;
}

export function cindirMes(
  dias: readonly string[],
  afastamentos: readonly AfastamentoFolha[],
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
