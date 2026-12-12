import { arredondarFracao, inteiroNaFaixa } from './valores';
import type { VerbaCalculada } from './verbas';

// DSR sobre horas extras: (valor de HE50 + HE100 do mes / dias uteis) x (domingos + feriados do mes).
export function calcularDsrHorasExtras(
  horasExtras: VerbaCalculada[],
  diasUteisMes: number,
  diasRepouso: number,
): VerbaCalculada[] {
  const totalHe = horasExtras
    .filter(({ codigo }) => codigo === 'HE50' || codigo === 'HE100')
    .reduce((soma, { valor }) => soma + valor, 0);
  if (totalHe === 0 || diasRepouso === 0) return [];
  if (!inteiroNaFaixa(diasUteisMes, 1, 31)) {
    throw new Error('dias uteis do mes invalidos');
  }
  return [
    {
      codigo: 'DSR_HE',
      evento: 'PROVENTO',
      valor: arredondarFracao(
        BigInt(totalHe) * BigInt(diasRepouso),
        BigInt(diasUteisMes),
      ),
    },
  ];
}
