import { MarcacaoLinha } from './ponto-leitura';
import { trabalhadoMin } from './regras/marcacao';
import { minutosParaHora } from './regras/hora';

export type MarcacaoDto = {
  vinculoId: string;
  dia: string;
  entrada: string;
  saidaIntervalo: string | null;
  retornoIntervalo: string | null;
  saida: string | null;
  atrasoMin: number;
  trabalhadoMin: number | null;
  origem: string;
  observacao: string | null;
  atualizadoEm: string;
};

const horaOuNula = (min: number | null): string | null =>
  min === null ? null : minutosParaHora(min);

// Marcacao para a resposta. trabalhadoMin so vem com saida (dia em aberto = null nesta resposta).
export function marcacaoDto(
  linha: MarcacaoLinha,
  atrasoMin: number,
  observacao: string | null,
): MarcacaoDto {
  return {
    vinculoId: linha.vinculoId,
    dia: linha.dia,
    entrada: minutosParaHora(linha.entrada),
    saidaIntervalo: horaOuNula(linha.saidaIntervalo),
    retornoIntervalo: horaOuNula(linha.retornoIntervalo),
    saida: horaOuNula(linha.saida),
    atrasoMin,
    trabalhadoMin: trabalhadoMin(linha),
    origem: linha.origem,
    observacao,
    atualizadoEm: linha.atualizadoEm.toISOString(),
  };
}

// Mes do vinculo: marcacoes do mes e totais (em minutos), saldo do banco e pendencias.
export type MesDto = {
  dias: MarcacaoDto[];
  trabalhadoMin: number;
  saldoMesMin: number;
  saldoBancoMin: number;
  pendencias: string[];
};
