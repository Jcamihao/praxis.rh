import { nomeMes } from './folha';
import type { OrigemVerba } from './origens';

export type EventoVerba = 'PROVENTO' | 'DEDUCAO';

export type VerbaHolerite = {
  codigo: string;
  descricao: string;
  evento: EventoVerba;
  valor: number;
  /** "De onde vem". Holerite antigo: lista vazia ou ausente, e nada aparece. */
  origens?: readonly OrigemVerba[];
};

/** Resposta de GET /folha/linhas/:id/holerite (CONTRATO-FOLHA 10-H). Valores em centavos. */
export type Holerite = {
  competencia: string;
  empresa: { nome: string; cnpj: string };
  empregado: {
    nome: string;
    cpfMascarado: string;
    cargo: string;
    matricula?: string;
  };
  verbas: VerbaHolerite[];
  resumo: { proventos: number; deducoes: number; liquido: number };
  bases: { inss: number; irrf: number; fgts: number };
  mensagem: string;
};

const INICIO_MENSAGEM_PREVIA = 'PRÉVIA';

/** A mensagem fixa do backend começa com PRÉVIA só enquanto a competência é CALCULADA. */
export function ehPrevia(holerite: Holerite): boolean {
  return holerite.mensagem.startsWith(INICIO_MENSAGEM_PREVIA);
}

/** Converte AAAA-MM em "Novembro de 2026". */
export function rotuloCompetenciaHolerite(competencia: string): string {
  const [ano, mes] = competencia.split('-');
  return `${nomeMes(Number(mes))} de ${ano}`;
}

export function nomeArquivoHolerite(
  holerite: Holerite,
  linhaId: string,
): string {
  return `holerite-${holerite.competencia}-${linhaId.slice(0, 8)}.pdf`;
}
