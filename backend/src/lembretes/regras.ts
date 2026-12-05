import { BadRequestException } from '@nestjs/common';
import { diasAteInicio } from '../admissoes/painel';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';

export const TAMANHO_TITULO = 120;
export type Situacao = 'ABERTO' | 'CONCLUIDO';

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

// AAAA-MM-DD que existe no calendario (2026-02-30 nao existe). A mensagem nunca ecoa o valor.
export function diaCivilValido(valor: unknown, campo: string): string {
  if (typeof valor !== 'string' || !DATA_RE.test(valor)) {
    throw new BadRequestException(`${campo} invalido`);
  }
  const data = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || diaCivil(data) !== valor) {
    throw new BadRequestException(`${campo} invalido`);
  }
  return valor;
}

// Dia civil como Date a meia-noite UTC: e assim que a coluna @db.Date guarda.
export function diaComoData(dia: string): Date {
  return new Date(`${dia}T00:00:00Z`);
}

// Espacos nas pontas saem; vazio ou acima de 120 caracteres = 400, sem ecoar o titulo.
export function tituloValido(valor: unknown): string {
  const limpo = typeof valor === 'string' ? valor.trim() : '';
  if (limpo === '' || limpo.length > TAMANHO_TITULO) {
    throw new BadRequestException(
      `titulo deve ter de 1 a ${TAMANHO_TITULO} caracteres`,
    );
  }
  return limpo;
}

// Dias de calendario ate vencer (fuso de Sao Paulo): hoje = 0, passado = negativo.
export function diasAteVencer(venceEm: string, agora: Date): number {
  return diasAteInicio(venceEm, agora);
}

// Atrasado = aberto com vencimento antes de hoje. Concluido nunca fica atrasado.
// Comparacao de texto AAAA-MM-DD: ordem lexica = ordem de calendario.
export function estaAtrasado(
  venceEm: string,
  situacao: Situacao,
  agora: Date,
): boolean {
  return situacao === 'ABERTO' && venceEm < hojeEmSaoPaulo(agora);
}
