import { escreverCsv, type CelulaCsv } from '../../exportacao/csv-escrita';

// Exportacao canonica da folha (task 14). Funcao pura: recebe o que a competencia FECHADA gravou
// e devolve o JSON (versao 1, fonte completa) e o CSV (resumo). Nao recalcula nada: so le e ordena.
export const VERSAO_EXPORTACAO = 1;
export const CABECALHO_CSV = [
  'empresa',
  'competencia',
  'vinculo',
  'codigo',
  'evento',
  'valor',
  'base',
] as const;

// Mesma ordem do GET /linhas: o enum do banco ordena PROVENTO antes de DEDUCAO.
const POSICAO_EVENTO = { PROVENTO: 0, DEDUCAO: 1 } as const;

export type EventoExportado = keyof typeof POSICAO_EVENTO;
export type TratamentoGravado = Record<string, boolean>;
export type VerbaExportavel = {
  codigo: string;
  evento: EventoExportado;
  valor: number;
  base: number | null;
  tratamento: TratamentoGravado;
};
export type LinhaExportavel = {
  vinculoId: string;
  pessoaId: string;
  liquido: number;
  baseInss: number;
  baseIrrf: number;
  baseFgts: number;
  avisos: string[];
  calculadaEm: string;
  verbas: VerbaExportavel[];
};
export type CompetenciaExportavel = {
  empresa: { id: string; nome: string; cnpj: string };
  competencia: string;
  fechadaEm: string;
  linhas: LinhaExportavel[];
};
export type ArquivosExportacao = { json: string; csv: string };

type CategoriaBase = 'inss' | 'irrf' | 'fgts' | '';

// Categoria unica da verba no CSV, por prioridade inss > irrf > fgts. Perde informacao de verbas
// que compoem varias bases: o JSON (baseCalculo, bases) e a fonte completa.
export function baseDaVerba(tratamento: TratamentoGravado): CategoriaBase {
  if (tratamento.tributavelInss) return 'inss';
  if (tratamento.tributavelIrrf) return 'irrf';
  if (tratamento.baseFgts) return 'fgts';
  return '';
}

export function montarExportacao(
  competencia: CompetenciaExportavel,
): ArquivosExportacao {
  const ordenada = ordenarLinhas(competencia);
  return {
    json: JSON.stringify(montarCanonico(competencia, ordenada), null, 2),
    csv: montarCsv(competencia, ordenada),
  };
}

function ordenarLinhas(competencia: CompetenciaExportavel): LinhaExportavel[] {
  return [...competencia.linhas]
    .sort((a, b) => comparar(a.vinculoId, b.vinculoId))
    .map((linha) => ({ ...linha, verbas: ordenarVerbas(linha.verbas) }));
}

function ordenarVerbas(verbas: VerbaExportavel[]): VerbaExportavel[] {
  return [...verbas].sort(
    (a, b) =>
      POSICAO_EVENTO[a.evento] - POSICAO_EVENTO[b.evento] ||
      comparar(a.codigo, b.codigo),
  );
}

function comparar(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function montarCanonico(
  competencia: CompetenciaExportavel,
  linhas: LinhaExportavel[],
) {
  return {
    versao: VERSAO_EXPORTACAO,
    empresa: {
      id: competencia.empresa.id,
      nome: competencia.empresa.nome,
      cnpj: competencia.empresa.cnpj,
    },
    competencia: competencia.competencia,
    fechadaEm: competencia.fechadaEm,
    linhas: linhas.map((linha) => ({
      vinculoId: linha.vinculoId,
      pessoaId: linha.pessoaId,
      verbas: linha.verbas.map((verba) => ({
        codigo: verba.codigo,
        evento: verba.evento,
        tratamento: tratamentoCanonico(verba.tratamento),
        valor: verba.valor,
        baseCalculo: verba.base,
      })),
      bases: {
        inss: linha.baseInss,
        irrf: linha.baseIrrf,
        fgts: linha.baseFgts,
      },
      liquido: linha.liquido,
      avisos: [...linha.avisos],
      calculadaEm: linha.calculadaEm,
    })),
    totais: totais(linhas),
  };
}

function tratamentoCanonico(tratamento: TratamentoGravado) {
  return {
    tributavelInss: tratamento.tributavelInss === true,
    tributavelIrrf: tratamento.tributavelIrrf === true,
    baseFgts: tratamento.baseFgts === true,
    indenizavel: tratamento.indenizavel === true,
    compensavel: tratamento.compensavel === true,
  };
}

function totais(linhas: LinhaExportavel[]) {
  let proventos = 0;
  let deducoes = 0;
  let liquido = 0;
  for (const linha of linhas) {
    liquido += linha.liquido;
    for (const verba of linha.verbas) {
      if (verba.evento === 'PROVENTO') proventos += verba.valor;
      else deducoes += verba.valor;
    }
  }
  return { proventos, deducoes, liquido };
}

function montarCsv(
  competencia: CompetenciaExportavel,
  linhas: LinhaExportavel[],
): string {
  const registros: CelulaCsv[][] = linhas.flatMap((linha) =>
    linha.verbas.map((verba) => [
      competencia.empresa.id,
      competencia.competencia,
      linha.vinculoId,
      verba.codigo,
      verba.evento,
      verba.valor,
      baseDaVerba(verba.tratamento),
    ]),
  );
  return escreverCsv(CABECALHO_CSV, registros);
}
