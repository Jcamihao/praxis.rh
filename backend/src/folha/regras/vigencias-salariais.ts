import { diaCivil, MS_POR_DIA, numeroDoDia } from '../../comum/datas';
import {
  diaCivilValido,
  type Competencia,
  type PeriodoCompetencia,
} from './entrada';
import { inteiroNaFaixa, type Centavos } from './valores';

export type VigenciaSalarial = {
  valor: Centavos;
  desde: string;
  ate: string | null;
  diasComVigor: number;
};

export type CalendarioDaLinha = {
  diasUteisDaCompetencia: readonly string[];
  admissao: string;
  desligamento: string | null;
};

export function periodoDaCompetencia({
  ano,
  mes,
}: Competencia): PeriodoCompetencia {
  if (!inteiroNaFaixa(ano, 1000, 9999) || !inteiroNaFaixa(mes, 1, 12)) {
    throw new Error('competencia invalida');
  }
  return {
    de: diaCivil(new Date(Date.UTC(ano, mes - 1, 1))),
    ate: diaCivil(new Date(Date.UTC(ano, mes, 0))),
  };
}

export function periodoValido(inicio: string, fim: string | null): boolean {
  return (
    diaCivilValido(inicio) &&
    (fim === null || (diaCivilValido(fim) && fim >= inicio))
  );
}

export function contemDia(
  inicio: string,
  fim: string | null,
  dia: string,
): boolean {
  return inicio <= dia && (fim === null || fim >= dia);
}

export function prepararCalendario(
  calendario: CalendarioDaLinha,
  periodo: PeriodoCompetencia,
  diasUteisMes: number,
) {
  if (!calendario) throw new Error('dias uteis da competencia nao confirmados');
  const { admissao, desligamento, diasUteisDaCompetencia } = calendario;
  const datasRecebidas: unknown = diasUteisDaCompetencia;
  if (
    !Array.isArray(datasRecebidas) ||
    diasUteisMes === 0 ||
    diasUteisDaCompetencia.length !== diasUteisMes ||
    new Set(diasUteisDaCompetencia).size !== diasUteisMes ||
    diasUteisDaCompetencia.some(
      (dia) => !diaCivilValido(dia) || !contemDia(periodo.de, periodo.ate, dia),
    )
  ) {
    throw new Error('dias uteis da competencia nao confirmados');
  }
  if (!periodoValido(admissao, desligamento)) {
    throw new Error('periodo do vinculo invalido');
  }
  const de = admissao > periodo.de ? admissao : periodo.de;
  const ate =
    desligamento !== null && desligamento < periodo.ate
      ? desligamento
      : periodo.ate;
  if (de > ate) throw new Error('vinculo fora da competencia');
  return {
    periodoAplicavel: { de, ate },
    diasUteisAplicaveis: diasUteisDaCompetencia.filter((dia) =>
      contemDia(de, ate, dia),
    ),
  };
}

export function remuneracaoEm(
  salarios: VigenciaSalarial[],
  dia: string,
): VigenciaSalarial {
  const vigencias = salarios.filter(({ desde, ate }) =>
    contemDia(desde, ate, dia),
  );
  if (vigencias.length !== 1) throw new Error('cobertura salarial invalida');
  return vigencias[0];
}

export function salarioProporcional(
  salarios: VigenciaSalarial[],
  diasUteisAplicaveis: string[],
  diasUteisMes: number,
  diasSemSalario: readonly string[] = [],
) {
  if (salarios.length === 0)
    throw new Error('vinculo sem salario na competencia');

  const contagens = new Map<VigenciaSalarial, number>();
  const pagos = new Map<VigenciaSalarial, number>();
  const semSalario = new Set(diasSemSalario);
  for (const salario of salarios) {
    const { valor, desde, ate, diasComVigor } = salario;
    if (!inteiroNaFaixa(valor, 1, Number.MAX_SAFE_INTEGER)) {
      throw new Error('salario da vigencia invalido');
    }
    if (
      !periodoValido(desde, ate) ||
      !inteiroNaFaixa(diasComVigor, 0, diasUteisMes)
    ) {
      throw new Error('dias de vigencia invalidos');
    }
    contagens.set(salario, 0);
    pagos.set(salario, 0);
  }

  for (const dia of diasUteisAplicaveis) {
    const salario = remuneracaoEm(salarios, dia);
    contagens.set(salario, (contagens.get(salario) ?? 0) + 1);
    if (!semSalario.has(dia)) {
      pagos.set(salario, (pagos.get(salario) ?? 0) + 1);
    }
  }

  let numerador = 0n;
  for (const [salario, contagem] of contagens) {
    if (salario.diasComVigor !== contagem) {
      throw new Error('dias de vigencia invalidos');
    }
    numerador += BigInt(salario.valor) * BigInt(pagos.get(salario) ?? 0);
  }
  return { numerador, denominador: BigInt(diasUteisMes) };
}

export function salarioDasHoras(
  salarios: VigenciaSalarial[],
  { de, ate }: PeriodoCompetencia,
): Centavos {
  const { valor } = remuneracaoEm(salarios, de);
  const ultimoDia = numeroDoDia(ate);
  for (let dia = numeroDoDia(de) + 1; dia <= ultimoDia; dia++) {
    const salario = remuneracaoEm(
      salarios,
      diaCivil(new Date(dia * MS_POR_DIA)),
    );
    if (salario.valor !== valor) {
      throw new Error('minutos sem rateio por vigencia salarial');
    }
  }
  return valor;
}
