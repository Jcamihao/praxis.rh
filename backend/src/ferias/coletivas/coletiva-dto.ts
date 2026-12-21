import { diaCivil } from '../../comum/datas';
import type { AvisosDaColetiva, PeriodoColetivo } from './regras-coletivas';

export type SituacaoFeriasColetivas = 'PLANEJADA' | 'APLICADA' | 'CANCELADA';

// Forma publica da campanha: so ids, datas do calendario e carimbos. Nunca nome de pessoa.
export type FeriasColetivaDto = {
  id: string;
  empresaClienteId: string;
  inicio: string;
  fim: string;
  situacao: SituacaoFeriasColetivas;
  avisoMinisterioEm: string | null;
  avisoSindicatoEm: string | null;
  avisoLocalEm: string | null;
  criadoEm: string;
  aplicadoEm: string | null;
  canceladoEm: string | null;
};

export const SELECAO_FERIAS_COLETIVAS = {
  id: true,
  empresaClienteId: true,
  inicio: true,
  fim: true,
  situacao: true,
  avisoMinisterioEm: true,
  avisoSindicatoEm: true,
  avisoLocalEm: true,
  criadoEm: true,
  aplicadoEm: true,
  canceladoEm: true,
} as const;

export type LinhaFeriasColetivas = {
  id: string;
  empresaClienteId: string;
  inicio: Date;
  fim: Date;
  situacao: string;
  avisoMinisterioEm: Date | null;
  avisoSindicatoEm: Date | null;
  avisoLocalEm: Date | null;
  criadoEm: Date;
  aplicadoEm: Date | null;
  canceladoEm: Date | null;
};

function diaOuNull(dia: Date | null): string | null {
  return dia === null ? null : diaCivil(dia);
}

export function feriasColetivaParaDto(
  linha: LinhaFeriasColetivas,
): FeriasColetivaDto {
  return {
    id: linha.id,
    empresaClienteId: linha.empresaClienteId,
    inicio: diaCivil(linha.inicio),
    fim: diaCivil(linha.fim),
    situacao: linha.situacao as SituacaoFeriasColetivas,
    avisoMinisterioEm: diaOuNull(linha.avisoMinisterioEm),
    avisoSindicatoEm: diaOuNull(linha.avisoSindicatoEm),
    avisoLocalEm: diaOuNull(linha.avisoLocalEm),
    criadoEm: linha.criadoEm.toISOString(),
    aplicadoEm: linha.aplicadoEm?.toISOString() ?? null,
    canceladoEm: linha.canceladoEm?.toISOString() ?? null,
  };
}

export function periodoDaColetiva(
  linha: LinhaFeriasColetivas,
): PeriodoColetivo {
  return { inicio: diaCivil(linha.inicio), fim: diaCivil(linha.fim) };
}

export function avisosDaColetiva(
  linha: LinhaFeriasColetivas,
): AvisosDaColetiva {
  return {
    inicio: diaCivil(linha.inicio),
    avisoMinisterioEm: diaOuNull(linha.avisoMinisterioEm),
    avisoSindicatoEm: diaOuNull(linha.avisoSindicatoEm),
    avisoLocalEm: diaOuNull(linha.avisoLocalEm),
  };
}
