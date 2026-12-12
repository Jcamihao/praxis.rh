import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';

export const TAMANHO_CARGO = 120;
export const TAMANHO_AREA = 60;
export type SituacaoVinculo = 'ATIVO' | 'DESLIGADO';

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

// AAAA-MM-DD que existe no calendario (2026-02-30 nao existe).
export function ehDiaCivil(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !DATA_RE.test(valor)) return false;
  const data = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && diaCivil(data) === valor;
}

// A mensagem nunca ecoa o valor.
export function diaCivilValido(valor: unknown, campo: string): string {
  if (!ehDiaCivil(valor)) {
    throw new BadRequestException(`${campo} invalido`);
  }
  return valor;
}

// Dia civil como Date a meia-noite UTC: e assim que a coluna @db.Date guarda.
export function diaComoData(dia: string): Date {
  return new Date(`${dia}T00:00:00Z`);
}

// Espacos nas pontas saem; vazio ou acima de 120 caracteres = 400.
export function cargoValido(valor: unknown): string {
  const limpo = typeof valor === 'string' ? valor.trim() : '';
  if (limpo === '' || limpo.length > TAMANHO_CARGO) {
    throw new BadRequestException(
      `cargo deve ter de 1 a ${TAMANHO_CARGO} caracteres`,
    );
  }
  return limpo;
}

// Area: texto livre de 1 a 60 caracteres, opcional. null = sem area (limpa). Vazio ou longa = 400.
export function areaValida(valor: unknown): string | null {
  if (valor === null) return null;
  const limpo = typeof valor === 'string' ? valor.trim() : '';
  if (limpo === '' || limpo.length > TAMANHO_AREA) {
    throw new BadRequestException(
      `area deve ter de 1 a ${TAMANHO_AREA} caracteres`,
    );
  }
  return limpo;
}

// ATIVO = sem data de desligamento, ou desligamento hoje ou depois (dia civil de Sao Paulo).
// DESLIGADO = desligamento antes de hoje. Comparacao de texto AAAA-MM-DD = ordem de calendario.
export function situacaoDoVinculo(
  dataDesligamento: string | null,
  agora: Date,
): SituacaoVinculo {
  if (dataDesligamento === null) return 'ATIVO';
  return dataDesligamento >= hojeEmSaoPaulo(agora) ? 'ATIVO' : 'DESLIGADO';
}

// Desligamento nunca antes da admissao (422). A checagem tambem existe no banco (CHECK).
export function desligamentoAposAdmissao(
  dataAdmissao: string,
  dataDesligamento: string,
): void {
  if (dataDesligamento < dataAdmissao) {
    throw new UnprocessableEntityException(
      'dataDesligamento anterior a dataAdmissao',
    );
  }
}
