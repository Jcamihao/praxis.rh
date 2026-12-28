import { somarDias } from './dias';
import type { AjusteDeJornada } from './banco';

// Aviso trabalhado: reducao de jornada (2 h por dia) ou os 7 ultimos dias corridos abonados.
// Datas AAAA-MM-DD (dia civil, America/Sao_Paulo); fim inclusivo.
export type AvisoDoPeriodo = {
  tipo: string;
  inicio: string;
  fim: string;
  reducao: string;
};

export type EfeitoDoAviso = { reducaoJornadaMin: number; diaAbonado: boolean };

export const REDUCAO_DUAS_HORAS_MIN = 120;
const DIAS_CORRIDOS_ABONADOS = 7;

const semEfeito = (): EfeitoDoAviso => ({
  reducaoJornadaMin: 0,
  diaAbonado: false,
});

// Efeito do aviso num dia. So o aviso TRABALHADO tem efeito; INDENIZADO e reducao NENHUMA devolvem zeros.
// DUAS_HORAS devolve 120 tambem em folga e feriado: quem chama so aplica nos dias de trabalho.
// Dias fora de [inicio, fim] devolvem zeros.
export function efeitoDoAviso(
  aviso: AvisoDoPeriodo,
  dia: string,
): EfeitoDoAviso {
  if (aviso.tipo !== 'TRABALHADO' || dia < aviso.inicio || dia > aviso.fim) {
    return semEfeito();
  }
  if (aviso.reducao === 'DUAS_HORAS_POR_DIA') {
    return { ...semEfeito(), reducaoJornadaMin: REDUCAO_DUAS_HORAS_MIN };
  }
  if (aviso.reducao === 'SETE_DIAS_CORRIDOS') {
    return {
      ...semEfeito(),
      diaAbonado: dia >= somarDias(aviso.fim, 1 - DIAS_CORRIDOS_ABONADOS),
    };
  }
  return semEfeito();
}

// Efeito do aviso num dia, ou zeros quando nao ha aviso.
export function efeitoDoAvisoOuNada(
  aviso: AvisoDoPeriodo | null,
  dia: string,
): EfeitoDoAviso {
  return aviso ? efeitoDoAviso(aviso, dia) : semEfeito();
}

// Folga e feriado nao tem jornada a reduzir: a reducao so vale em dia de trabalho (o abono nao muda).
export function efeitoNoDia(
  efeito: EfeitoDoAviso,
  diaDeTrabalho: boolean,
): EfeitoDoAviso {
  return diaDeTrabalho ? efeito : { ...efeito, reducaoJornadaMin: 0 };
}

// Ajuste por dia do aviso para o banco, as pendencias e o saldo do mes (undefined sem aviso: jornada normal).
export function ajusteDoAviso(
  aviso: AvisoDoPeriodo | null,
): AjusteDeJornada | undefined {
  return aviso ? (dia) => efeitoDoAviso(aviso, dia) : undefined;
}
