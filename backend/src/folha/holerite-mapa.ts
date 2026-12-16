import { HoleriteInvalidoError } from './pdf/holerite-validacao';
import type {
  EventoVerba,
  HoleriteJson,
  VerbaHolerite,
} from './pdf/holerite-tipos';
import { rotuloDaVerba } from './holerite-rotulos';
import type { OrigemVerba } from './regras/origens-verba';

// origens: JSON da linha gravada. Ausente ou NULL (linha antiga) vira lista vazia.
export type VerbaLinha = {
  codigo: string;
  evento: string;
  valor: number;
  origens?: unknown;
};

// Entrada pura: tudo ja lido (linha gravada, verbas, empresa, empregado, cargo na data).
export type EntradaHolerite = {
  competencia: { ano: number; mes: number };
  estado: 'CALCULADA' | 'FECHADA';
  empresa: { nome: string; cnpj: string };
  empregado: { nome: string; cpfMascarado: string; cargo: string };
  liquido: number;
  bases: { inss: number; irrf: number; fgts: number };
  verbas: VerbaLinha[];
};

export const MENSAGEM_FECHADA = 'Holerite da competência fechada.';
export const MENSAGEM_PREVIA =
  'PRÉVIA: competência ainda não fechada; valores podem mudar.';

const ORDEM_EVENTO: Record<EventoVerba, number> = { PROVENTO: 0, DEDUCAO: 1 };

// Regra pura linha+verbas -> HoleriteJson. Informativo (evento fora de PROVENTO/DEDUCAO) nao entra.
// O liquido e o gravado na linha: se nao bater com as verbas, validarHolerite recusa.
export function montarHolerite(entrada: EntradaHolerite): HoleriteJson {
  const verbas = verbasDoHolerite(entrada.verbas);
  return {
    competencia: competenciaTexto(entrada.competencia),
    empresa: { ...entrada.empresa },
    empregado: { ...entrada.empregado },
    verbas,
    resumo: {
      proventos: somar(verbas, 'PROVENTO'),
      deducoes: somar(verbas, 'DEDUCAO'),
      liquido: entrada.liquido,
    },
    bases: { ...entrada.bases },
    mensagem: entrada.estado === 'FECHADA' ? MENSAGEM_FECHADA : MENSAGEM_PREVIA,
  };
}

function verbasDoHolerite(linhas: VerbaLinha[]): VerbaHolerite[] {
  return linhas
    .filter(ehVerbaDoHolerite)
    .sort(
      (a, b) =>
        ORDEM_EVENTO[a.evento] - ORDEM_EVENTO[b.evento] ||
        compararCodigos(a.codigo, b.codigo),
    )
    .map(paraVerbaHolerite);
}

function ehVerbaDoHolerite(
  verba: VerbaLinha,
): verba is VerbaLinha & { evento: EventoVerba } {
  return verba.evento in ORDEM_EVENTO;
}

function paraVerbaHolerite(
  verba: VerbaLinha & { evento: EventoVerba },
): VerbaHolerite {
  const rotulo = rotuloDaVerba(verba.codigo);
  if (!rotulo) throw new HoleriteInvalidoError();
  return {
    codigo: rotulo.codigo,
    descricao: rotulo.descricao,
    evento: verba.evento,
    valor: verba.valor,
    origens: lerOrigens(verba.origens),
  };
}

function lerOrigens(valor: unknown): OrigemVerba[] {
  return Array.isArray(valor) ? (valor as OrigemVerba[]) : [];
}

function compararCodigos(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function somar(verbas: VerbaHolerite[], evento: EventoVerba): number {
  return verbas
    .filter((v) => v.evento === evento)
    .reduce((total, v) => total + v.valor, 0);
}

function competenciaTexto({ ano, mes }: { ano: number; mes: number }): string {
  return `${ano}-${String(mes).padStart(2, '0')}`;
}
