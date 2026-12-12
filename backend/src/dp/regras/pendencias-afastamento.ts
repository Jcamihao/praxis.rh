import { numeroDoDia, somarDias } from '../../comum/datas';
import type { PrazoVigente } from './prazos';

// Regras puras das pendencias do afastamento (plano DP fase 1, task 4). Nada aqui toca banco:
// periodos e tabela entram como dados; as fontes em src/lembretes so buscam e montam candidato.

// Somatorio do art. 60 c/c art. 29-A da Lei 8.213: licencas do mesmo vinculo que somam mais de
// 15 dias dentro de uma janela de 60 dias pedem registro de afastamento (o DP da empresa nao
// pode deixar isso correr pela folha informal). Janela fecha inclusiva: [a, a+59].
export const JANELA_SOMA_DIAS = 60;
export const LIMITE_SOMA_DIAS = 15;

// Pendencia de prazo: apita quando o vencimento do prazo vigente esta a no maximo 15 dias
// (inclui quem ja venceu — a pendencia existente continua la ate sumir a condicao).
export const JANELA_PRAZO_DIAS = 15;

export type PeriodoAusencia = { inicio: string; fim: string };
export type PeriodoAfastamento = { inicio: string; fim: string | null };

export type CandidatoSoma = {
  inicioJanela: string;
  somaDias: number;
  venceEm: string;
};

// Primeiro dia de ausencia e o anchor da janela; o primeiro anchor que passa e O candidato do
// vinculo (janelas seguintes so adiariam a mesma pendencia). Afastamento que encosta na janela
// silencia: o registro que a pendencia pede ja existe.
export function primeiraSomaQualificada(
  ausencias: PeriodoAusencia[],
  afastamentos: PeriodoAfastamento[],
): CandidatoSoma | null {
  const ordenadas = [...ausencias].sort((a, b) =>
    a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0,
  );
  for (const ancora of ordenadas) {
    const fimJanela = somarDias(ancora.inicio, JANELA_SOMA_DIAS - 1);
    const coberto = afastamentos.some(
      (af) =>
        af.inicio <= fimJanela && (af.fim === null || af.fim >= ancora.inicio),
    );
    if (coberto) continue;
    // dias CONTADOS UNION, nao soma de periodos: ausencia sobreposta nao conta duas vezes.
    const recortadas = ordenadas
      .map((au) => ({
        inicio: au.inicio > ancora.inicio ? au.inicio : ancora.inicio,
        fim: au.fim < fimJanela ? au.fim : fimJanela,
      }))
      .filter((p) => p.fim >= p.inicio)
      .sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
    let soma = 0;
    let atual: { inicio: string; fim: string } | null = null;
    for (const p of recortadas) {
      if (atual !== null && p.inicio <= somarDias(atual.fim, 1)) {
        if (p.fim > atual.fim) atual.fim = p.fim;
        continue;
      }
      if (atual !== null)
        soma += numeroDoDia(atual.fim) - numeroDoDia(atual.inicio) + 1;
      atual = { ...p };
    }
    if (atual !== null) {
      soma += numeroDoDia(atual.fim) - numeroDoDia(atual.inicio) + 1;
    }
    if (soma > LIMITE_SOMA_DIAS) {
      return {
        inicioJanela: ancora.inicio,
        somaDias: soma,
        venceEm: somarDias(ancora.inicio, LIMITE_SOMA_DIAS),
      };
    }
  }
  return null;
}

// true quando o prazo vigente merece pendencia hoje: dentro da janela ou ja vencido.
export function prazoPendente(
  prazo: PrazoVigente | null,
  hoje: string,
): prazo is PrazoVigente {
  return prazo !== null && prazo.venceEm <= somarDias(hoje, JANELA_PRAZO_DIAS);
}
