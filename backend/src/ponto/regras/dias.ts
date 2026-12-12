import { BadRequestException } from '@nestjs/common';

// Limite de dias de uma consulta por faixa: protege a memoria. Estourar e erro de programacao.
export const MAX_DIAS_CONSULTA = 400;

// Dia civil AAAA-MM-DD e dia da semana (0 = domingo, igual ao bit 0 da mascara de dias uteis).
export function diaDaSemana(dia: string): number {
  return new Date(`${dia}T00:00:00Z`).getUTCDay();
}

export function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Dias de De ate Ate, inclusive, em ordem crescente. Texto AAAA-MM-DD compara como calendario.
export function diasDoIntervalo(de: string, ate: string): string[] {
  const dias: string[] = [];
  let atual = de;
  while (atual <= ate) {
    dias.push(atual);
    if (dias.length > MAX_DIAS_CONSULTA) {
      throw new Error('intervalo de dias acima do limite');
    }
    if (atual === ate) break;
    atual = somarDias(atual, 1);
  }
  return dias;
}

const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// Primeiro e ultimo dia de um mes AAAA-MM. Mes invalido = 400 (mensagem fixa).
export function faixaDoMes(mes: string): { de: string; ate: string } {
  if (!MES_RE.test(mes)) throw new BadRequestException('mes invalido');
  const [ano, numero] = mes.split('-').map(Number);
  const ultimo = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, '0')}` };
}
