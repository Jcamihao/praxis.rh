import type { OrigemVerba } from '../regras/origens-verba';

export type EventoVerba = 'PROVENTO' | 'DEDUCAO';

export type VerbaHolerite = {
  codigo: string;
  descricao: string;
  evento: EventoVerba;
  valor: number;
  origens?: OrigemVerba[];
};

export type HoleriteJson = {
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
