import { proximoDiaUtil } from './dia-util';
import { feriadosDoPrazo } from './feriados-nacionais';

// Prazo da CAT: 1º dia util seguinte ao da ocorrencia, sem fim de semana, feriado nacional
// nem dia nao util cadastrado pelo escritorio.
export function prazoEnvioCat(
  ocorridoDia: string,
  diasNaoUteisDoEscritorio: readonly string[],
): string {
  return proximoDiaUtil(
    ocorridoDia,
    feriadosDoPrazo(ocorridoDia, diasNaoUteisDoEscritorio),
  );
}
