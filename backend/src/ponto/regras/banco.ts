import { Batidas, trabalhadoMin } from './marcacao';
import { ContextoDias, ehDiaUtil } from './calendario';
import { Jornada } from './jornada';
import { diasDoIntervalo } from './dias';

export type MarcacaoDoDia = Batidas & { dia: string };

// Saldo de um dia completo: dia util desconta a jornada; dia nao util (fim de semana, feriado) credita tudo.
export function deltaDoDia(
  dia: string,
  trabalhado: number,
  jornada: Jornada,
  ctx: ContextoDias,
): number {
  return ehDiaUtil(dia, jornada, ctx)
    ? trabalhado - jornada.jornadaDiariaMin
    : trabalhado;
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
    total += deltaDoDia(m.dia, trabalhado, p.jornada, p.ctx);
  }
  return total;
}

// Pendencia: dia util na janela [de, ate], depois da admissao e ate o desligamento, sem saida registrada.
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
}): string[] {
  const inicio = p.de > p.admissao ? p.de : p.admissao;
  const fim =
    p.desligamento !== null && p.desligamento < p.ate ? p.desligamento : p.ate;
  return diasDoIntervalo(inicio, fim).filter((dia) => {
    if (!ehDiaUtil(dia, p.jornada, p.ctx)) return false;
    const m = p.marcacoes.get(dia);
    if (m === undefined) return !p.presumeSemRegistro;
    return m.saida === null;
  });
}
