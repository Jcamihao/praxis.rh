import { Batidas, trabalhadoMin } from './marcacao';
import { ContextoDias, ehDiaUtil } from './calendario';
import { Jornada } from './jornada';
import { diasDoIntervalo } from './dias';

export type MarcacaoDoDia = Batidas & { dia: string };

// Ajuste de jornada do dia (ex.: reducao ou dia abonado vindos de fora do ponto). Ausente = jornada normal.
export type AjusteDoDia = { reducaoJornadaMin: number; diaAbonado: boolean };
export type AjusteDeJornada = (dia: string) => AjusteDoDia;
const SEM_AJUSTE: AjusteDoDia = { reducaoJornadaMin: 0, diaAbonado: false };

// Saldo de um dia completo: dia util desconta a jornada exigida; dia nao util (fim de semana, feriado) credita tudo.
// Dia abonado credita o trabalhado, sem desconto.
export function deltaDoDia(
  dia: string,
  trabalhado: number,
  jornada: Jornada,
  ctx: ContextoDias,
  ajuste: AjusteDoDia = SEM_AJUSTE,
): number {
  if (ajuste.diaAbonado || !ehDiaUtil(dia, jornada, ctx)) return trabalhado;
  const exigida = Math.max(
    0,
    jornada.jornadaDiariaMin - ajuste.reducaoJornadaMin,
  );
  return trabalhado - exigida;
}

// Saldo do banco do vinculo: so marcacoes COMPLETAS, de admissao ate hoje (e ate o desligamento), mais ajustes.
// Dia util sem marcacao nao entra aqui: vira pendencia.
export function saldoDoVinculo(p: {
  admissao: string;
  desligamento: string | null;
  hoje: string;
  jornada: Jornada;
  ctx: ContextoDias;
  marcacoes: Iterable<MarcacaoDoDia>;
  ajustesMin: number;
  ajusteDoDia?: AjusteDeJornada;
}): number {
  let total = p.ajustesMin;
  for (const m of p.marcacoes) {
    const fora =
      m.dia < p.admissao ||
      m.dia > p.hoje ||
      (p.desligamento !== null && m.dia > p.desligamento);
    if (fora) continue;
    const trabalhado = trabalhadoMin(m);
    if (trabalhado === null) continue;
    total += deltaDoDia(
      m.dia,
      trabalhado,
      p.jornada,
      p.ctx,
      p.ajusteDoDia?.(m.dia),
    );
  }
  return total;
}

// Pendencia: dia util na janela [de, ate], depois da admissao e ate o desligamento, sem saida registrada.
// Dia abonado (aviso trabalhado) sem marcacao nao e pendencia.
// presumeSemRegistro (registro por excecao vigente): dia util SEM marcacao nao e mais pendencia (vale
// como trabalho presumido); entrada sem saida continua pendencia. Sem o flag, comportamento identico.
export function pendenciasDoVinculo(p: {
  de: string;
  ate: string;
  admissao: string;
  desligamento: string | null;
  jornada: Jornada;
  ctx: ContextoDias;
  marcacoes: ReadonlyMap<string, Batidas>;
  presumeSemRegistro?: boolean;
  ajusteDoDia?: AjusteDeJornada;
}): string[] {
  const inicio = p.de > p.admissao ? p.de : p.admissao;
  const fim =
    p.desligamento !== null && p.desligamento < p.ate ? p.desligamento : p.ate;
  return diasDoIntervalo(inicio, fim).filter((dia) => {
    if (!ehDiaUtil(dia, p.jornada, p.ctx)) return false;
    const m = p.marcacoes.get(dia);
    if (m === undefined) {
      const abonado = p.ajusteDoDia?.(dia).diaAbonado === true;
      return !p.presumeSemRegistro && !abonado;
    }
    return m.saida === null;
  });
}
