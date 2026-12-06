import { BadRequestException } from '@nestjs/common';
import { horaParaMinutos } from './hora';

// Jornada do vinculo. diasUteis e mascara de 7 bits: domingo = bit 0 ... sabado = bit 6.
export type Jornada = {
  entradaPrevistaMin: number;
  jornadaDiariaMin: number;
  diasUteis: number;
};

// Padrao sem linha no banco: 09:00, 8 h, segunda a sexta (bits 1 a 5 = 62).
export const JORNADA_PADRAO: Jornada = {
  entradaPrevistaMin: 540,
  jornadaDiariaMin: 480,
  diasUteis: 62,
};

export function jornadaDaLinha(linha: Jornada | null): Jornada {
  return linha ?? JORNADA_PADRAO;
}

export function mascaraDeDias(dias: unknown): number {
  const validos =
    Array.isArray(dias) &&
    dias.length >= 1 &&
    dias.length <= 7 &&
    dias.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!validos) throw new BadRequestException('diasUteis invalido');
  return (dias as number[]).reduce((mascara, d) => mascara | (1 << d), 0);
}

export function diasDaMascara(mascara: number): number[] {
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => (mascara & (1 << d)) !== 0);
}

export function jornadaDoDto(dto: {
  entradaPrevista: string;
  jornadaDiariaMin: number;
  diasUteis: unknown;
}): Jornada {
  const entradaPrevistaMin = horaParaMinutos(dto.entradaPrevista);
  const { jornadaDiariaMin } = dto;
  if (
    !Number.isInteger(jornadaDiariaMin) ||
    jornadaDiariaMin < 60 ||
    jornadaDiariaMin > 720
  ) {
    throw new BadRequestException('jornada fora da faixa');
  }
  return {
    entradaPrevistaMin,
    jornadaDiariaMin,
    diasUteis: mascaraDeDias(dto.diasUteis),
  };
}
