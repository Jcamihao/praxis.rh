import { BadRequestException } from '@nestjs/common';
import { hojeEmSaoPaulo, MS_POR_DIA, numeroDoDia } from '../comum/datas';
import { ehDiaCivil } from '../pessoas/regras';

export const ANOS_MAXIMO_VALIDADE = 20;

export type SituacaoValidade = 'VENCIDO' | 'VENCE_HOJE' | 'A_VENCER';
export type ClassificacaoValidade = {
  diasRestantes: number;
  situacao: SituacaoValidade;
};

// Validade informada na conferencia: dia civil real, nao antes do dia do envio e no maximo 20 anos a frente.
export function validadeValida(
  valor: string,
  enviadoEm: Date,
  agora: Date,
): string {
  if (!ehDiaCivil(valor)) throw new BadRequestException('validade invalida');
  if (valor < hojeEmSaoPaulo(enviadoEm)) {
    throw new BadRequestException('validade anterior ao envio');
  }
  if (valor > limiteDaValidade(agora)) {
    throw new BadRequestException(
      `validade alem de ${ANOS_MAXIMO_VALIDADE} anos`,
    );
  }
  return valor;
}

export function limiteDaValidade(agora: Date): string {
  return somarAnosCivis(hojeEmSaoPaulo(agora), ANOS_MAXIMO_VALIDADE);
}

// Soma anos a um dia AAAA-MM-DD. 29/02 em ano nao bissexto vira 28/02.
export function somarAnosCivis(dia: string, anos: number): string {
  const [ano, mes, diaDoMes] = dia.split('-').map(Number);
  const anoNovo = ano + anos;
  const ultimoDiaDoMes = new Date(Date.UTC(anoNovo, mes, 0)).getUTCDate();
  const diaFinal = Math.min(diaDoMes, ultimoDiaDoMes);
  return `${anoNovo}-${pad(mes)}-${pad(diaFinal)}`;
}

// Dias restantes ate a validade (negativo = ja venceu). Compara dias civis de Sao Paulo, nunca instantes.
export function classificarValidade(
  validade: string,
  agora: Date,
): ClassificacaoValidade {
  const diasRestantes =
    numeroDoDia(validade) - numeroDoDia(hojeEmSaoPaulo(agora));
  return { diasRestantes, situacao: situacaoDosDias(diasRestantes) };
}

// Dia civil de Sao Paulo daqui a N dias (N pode ser zero).
export function ateDia(agora: Date, dias: number): string {
  const hoje = numeroDoDia(hojeEmSaoPaulo(agora));
  return new Date((hoje + dias) * MS_POR_DIA).toISOString().slice(0, 10);
}

function situacaoDosDias(diasRestantes: number): SituacaoValidade {
  if (diasRestantes < 0) return 'VENCIDO';
  if (diasRestantes === 0) return 'VENCE_HOJE';
  return 'A_VENCER';
}

function pad(numero: number): string {
  return String(numero).padStart(2, '0');
}
