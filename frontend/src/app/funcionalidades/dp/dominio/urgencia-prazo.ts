import { diasEntre } from './data-dp';

export type NivelUrgencia = 'perto' | 'vencido' | 'ok';

export type UrgenciaPrazo = {
  nivel: NivelUrgencia;
  dias: number;
  texto: string;
};

/** Prazo a 7 dias ou menos aparece como perto (regra do design). */
export const DIAS_PARA_PERTO = 7;

function contarDias(quantidade: number): string {
  return `${quantidade} ${quantidade === 1 ? 'dia' : 'dias'}`;
}

/** Vencido, perto ou ok, com o texto dos dias. `hoje` entra por parâmetro. */
export function urgenciaDoPrazo(venceEm: string, hoje: string): UrgenciaPrazo {
  const dias = diasEntre(hoje, venceEm);
  if (dias < 0) {
    return { nivel: 'vencido', dias, texto: `Vencido há ${contarDias(-dias)}` };
  }
  if (dias <= DIAS_PARA_PERTO) {
    return { nivel: 'perto', dias, texto: `Faltam ${contarDias(dias)}` };
  }
  return { nivel: 'ok', dias, texto: `Faltam ${dias} dias` };
}
