import { BadRequestException } from '@nestjs/common';
import { diaCivil, MS_POR_DIA, numeroDoDia } from '../../comum/datas';
import { diasCorridos, somarDias, somarMeses } from '../regras';

// Regras de ferias coletivas (CLT, arts. 139 a 141). Regra em validacao: sem parecer de advogado ou contador.
// Dia civil AAAA-MM-DD em todo o modulo; comparacao de texto = ordem de calendario.

export const MINIMO_DIAS_PERIODO = 10;
export const MAXIMO_PERIODOS_POR_ANO = 2;
export const ANTECEDENCIA_AVISO_DIAS = 15;
export const MESES_PARA_DIREITO = 12;
// Quando true, aplicar fica bloqueado sem os tres avisos. Hoje so devolve pendencias (decisao aberta do dono).
export const BLOQUEIA_APLICAR_SEM_AVISOS = false;

export type PeriodoColetivo = { inicio: string; fim: string };

export const DESTINATARIOS_AVISO = [
  'MINISTERIO',
  'SINDICATO',
  'LOCAL',
] as const;
export type DestinatarioAviso = (typeof DESTINATARIOS_AVISO)[number];
export type SituacaoAviso = 'FALTA' | 'TARDIO' | 'EM_DIA';

export type PendenciaAviso = {
  destinatario: DestinatarioAviso;
  situacao: SituacaoAviso;
  prazo: string;
  atrasado?: boolean;
};

export type AvisosDaColetiva = {
  inicio: string;
  avisoMinisterioEm: string | null;
  avisoSindicatoEm: string | null;
  avisoLocalEm: string | null;
};

export type VinculoParaColetiva = {
  dataAdmissao: string;
  dataDesligamento: string | null;
};

export type ClassificacaoVinculo = 'INELEGIVEL' | 'INTEGRAL' | 'PROPORCIONAL';

const MENSAGEM_DATA_INVALIDA = 'data do periodo invalida';
const MENSAGEM_FIM_ANTERIOR = 'fim anterior ao inicio do periodo coletivo';
const MENSAGEM_POUCOS_DIAS = 'periodo coletivo deve ter ao menos 10 dias';
const MENSAGEM_LIMITE_ANUAL =
  'limite de 2 periodos coletivos por ano civil atingido';
const MENSAGEM_SOBREPOSICAO =
  'periodo coletivo sobrepoe outro periodo coletivo';

const FORMATO_DIA_CIVIL = /^\d{4}-\d{2}-\d{2}$/;

function ehDiaCivilValido(dia: string): boolean {
  if (!FORMATO_DIA_CIVIL.test(dia)) return false;
  return diaCivil(new Date(numeroDoDia(dia) * MS_POR_DIA)) === dia;
}

function seSobrepoe(a: PeriodoColetivo, b: PeriodoColetivo): boolean {
  return a.inicio <= b.fim && b.inicio <= a.fim;
}

export function validarPeriodoColetivo(
  periodo: PeriodoColetivo,
  existentesNoAno: PeriodoColetivo[],
): void {
  if (!ehDiaCivilValido(periodo.inicio) || !ehDiaCivilValido(periodo.fim)) {
    throw new BadRequestException(MENSAGEM_DATA_INVALIDA);
  }
  if (periodo.fim < periodo.inicio) {
    throw new BadRequestException(MENSAGEM_FIM_ANTERIOR);
  }
  if (diasCorridos(periodo.inicio, periodo.fim) < MINIMO_DIAS_PERIODO) {
    throw new BadRequestException(MENSAGEM_POUCOS_DIAS);
  }
  if (existentesNoAno.some((existente) => seSobrepoe(existente, periodo))) {
    throw new BadRequestException(MENSAGEM_SOBREPOSICAO);
  }
  const anoDoInicio = periodo.inicio.slice(0, 4);
  const periodosNoAno = existentesNoAno.filter(
    (existente) => existente.inicio.slice(0, 4) === anoDoInicio,
  );
  if (periodosNoAno.length >= MAXIMO_PERIODOS_POR_ANO) {
    throw new BadRequestException(MENSAGEM_LIMITE_ANUAL);
  }
}

export function prazoDoAviso(inicio: string): string {
  return somarDias(inicio, -ANTECEDENCIA_AVISO_DIAS);
}

function dataDoAviso(
  avisos: AvisosDaColetiva,
  destinatario: DestinatarioAviso,
): string | null {
  const datas: Record<DestinatarioAviso, string | null> = {
    MINISTERIO: avisos.avisoMinisterioEm,
    SINDICATO: avisos.avisoSindicatoEm,
    LOCAL: avisos.avisoLocalEm,
  };
  return datas[destinatario];
}

function pendenciaDoAviso(
  avisos: AvisosDaColetiva,
  destinatario: DestinatarioAviso,
  hoje: string,
): PendenciaAviso {
  const prazo = prazoDoAviso(avisos.inicio);
  const data = dataDoAviso(avisos, destinatario);
  if (data === null) {
    return { destinatario, situacao: 'FALTA', prazo, atrasado: hoje > prazo };
  }
  return { destinatario, situacao: data > prazo ? 'TARDIO' : 'EM_DIA', prazo };
}

export function pendenciasDeAviso(
  avisos: AvisosDaColetiva,
  hoje: string,
): PendenciaAviso[] {
  const destinatarios: DestinatarioAviso[] = [
    'MINISTERIO',
    'SINDICATO',
    'LOCAL',
  ];
  return destinatarios.map((destinatario) =>
    pendenciaDoAviso(avisos, destinatario, hoje),
  );
}

export function classificarVinculo(
  vinculo: VinculoParaColetiva,
  periodo: PeriodoColetivo,
): ClassificacaoVinculo {
  const admitidoDepois = vinculo.dataAdmissao > periodo.inicio;
  const desligadoAteOFim =
    vinculo.dataDesligamento !== null && vinculo.dataDesligamento < periodo.fim;
  if (admitidoDepois || desligadoAteOFim) return 'INELEGIVEL';
  const direitoEm = somarMeses(vinculo.dataAdmissao, MESES_PARA_DIREITO);
  return direitoEm <= periodo.inicio ? 'INTEGRAL' : 'PROPORCIONAL';
}

export function conflitoDeSobreposicao(
  periodo: PeriodoColetivo,
  ausenciasDoVinculo: PeriodoColetivo[],
): boolean {
  return ausenciasDoVinculo.some((ausencia) => seSobrepoe(ausencia, periodo));
}
