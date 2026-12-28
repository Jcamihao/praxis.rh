import { diaDaSemana } from './dias';
import { Jornada } from './jornada';

// Ausencia ja filtrada (situacao diferente de CANCELADA). Datas AAAA-MM-DD, fim inclusivo.
export type Ausencia = {
  tipo: string;
  inicio: string;
  fim: string;
  abonoDias?: number | null;
  // Situacao lida do banco. Sem ela, quem monta o contexto ja filtrou as que nao ocupam o vinculo.
  situacao?: string;
  // Categoria de pagamento (folha). O ponto nao interpreta; a especie clinica nunca chega aqui.
  categoria?: string | null;
};

// Dados do escritorio e do vinculo que definem se um dia e de trabalho.
export type ContextoDias = {
  diasNaoUteis: ReadonlySet<string>;
  ausencias: readonly Ausencia[];
};

// Tipos que impedem lancar marcacao no dia (409). FALTA e OUTRO nao bloqueiam.
export const TIPOS_QUE_IMPEDEM_MARCACAO = ['FERIAS', 'LICENCA', 'ATESTADO'];

// Ausencias que a folha nao desconta como atraso: as que impedem marcacao e a falta.
const TIPOS_SEM_ATRASO = [...TIPOS_QUE_IMPEDEM_MARCACAO, 'FALTA'];
// Pedido pendente, recusado ou cancelado nao chega a folha.
const SITUACOES_SEM_EFEITO = ['PEDIDA', 'RECUSADA', 'CANCELADA'];

export function cobertoPorAusenciaSemAtraso(
  dia: string,
  ausencias: readonly Ausencia[],
): boolean {
  const efetivas = ausencias.filter(
    (a) => !SITUACOES_SEM_EFEITO.includes(a.situacao ?? ''),
  );
  return cobertoPorAusencia(dia, efetivas, TIPOS_SEM_ATRASO);
}

export function cobertoPorAusencia(
  dia: string,
  ausencias: readonly Ausencia[],
  tipos?: readonly string[],
): boolean {
  return ausencias.some(
    (a) =>
      (tipos === undefined || tipos.includes(a.tipo)) &&
      a.inicio <= dia &&
      dia <= a.fim,
  );
}

// Dia de trabalho: o dia da semana esta na jornada e nao e feriado ou ponte do escritorio.
export function ehDiaDeTrabalho(
  dia: string,
  jornada: Jornada,
  ctx: ContextoDias,
): boolean {
  const naJornada = (jornada.diasUteis & (1 << diaDaSemana(dia))) !== 0;
  return naJornada && !ctx.diasNaoUteis.has(dia);
}

// Dia util (regra de saldo e pendencia): dia de trabalho e sem nenhuma ausencia cobrindo.
export function ehDiaUtil(
  dia: string,
  jornada: Jornada,
  ctx: ContextoDias,
): boolean {
  return (
    ehDiaDeTrabalho(dia, jornada, ctx) &&
    !cobertoPorAusencia(dia, ctx.ausencias)
  );
}
