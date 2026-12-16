// Regras puras do calendario de obrigacoes (DP fase 3, bloco E). Datas civis AAAA-MM-DD e
// competencia AAAA-MM (mes do vencimento). Vencimentos e rotulos veem da tabela OBRIGACOES
// (folha/regras/obrigacoes.ts) -- aqui so a maquina de estados: A_FAZER -> CONFERIDO ->
// TRANSMITIDO. "Feito sem conferencia nao conta": nao se pula nem se transmite direto.
// Voltar e permitido de CONFERIDO (quem conferiu se enganou); de TRANSMITIDO so o ADMIN,
// porque transmitir e fato externo ao sistema.

export const ESTADOS_OBRIGACAO = [
  'A_FAZER',
  'CONFERIDO',
  'TRANSMITIDO',
] as const;
export type EstadoObrigacao = (typeof ESTADOS_OBRIGACAO)[number];

export type PapelTransicao = 'ADMIN' | 'ANALISTA';

export type Carimbos = {
  estado: EstadoObrigacao;
  conferidoEm: string | null;
  conferidoPorId: string | null;
  transmitidoEm: string | null;
  transmitidoPorId: string | null;
};

export type LinhaCalendario = Carimbos;

export type ResultadoTransicao =
  | { tipo: 'mesmo' }
  | { tipo: 'proibida'; motivo: string }
  | { tipo: 'valida'; dados: Carimbos };

const COMPETENCIA_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function competenciaValida(texto: string): boolean {
  return COMPETENCIA_RE.test(texto);
}

// Meio do mes: referencia segura para calcular os vencimentos da competencia (a regra mensal
// vence no mes seguinte ao da referencia; recuo de feriado nao cruza mes).
export function diaDeReferenciaDaCompetencia(competencia: string): string {
  return `${competencia}-15`;
}

export function transicaoDeEstado(
  linha: LinhaCalendario,
  para: EstadoObrigacao,
  papel: PapelTransicao,
  usuarioId: string,
  agoraIso: string,
): ResultadoTransicao {
  const de = linha.estado;
  if (de === para) return { tipo: 'mesmo' };
  if (de === 'A_FAZER' && para === 'CONFERIDO') {
    return {
      tipo: 'valida',
      dados: {
        estado: para,
        conferidoEm: agoraIso,
        conferidoPorId: usuarioId,
        transmitidoEm: null,
        transmitidoPorId: null,
      },
    };
  }
  if (de === 'CONFERIDO' && para === 'A_FAZER') {
    return {
      tipo: 'valida',
      dados: {
        estado: para,
        conferidoEm: null,
        conferidoPorId: null,
        transmitidoEm: null,
        transmitidoPorId: null,
      },
    };
  }
  if (de === 'CONFERIDO' && para === 'TRANSMITIDO') {
    return {
      tipo: 'valida',
      dados: {
        estado: para,
        conferidoEm: linha.conferidoEm,
        conferidoPorId: linha.conferidoPorId,
        transmitidoEm: agoraIso,
        transmitidoPorId: usuarioId,
      },
    };
  }
  if (de === 'TRANSMITIDO' && para === 'CONFERIDO') {
    if (papel !== 'ADMIN') {
      return {
        tipo: 'proibida',
        motivo: 'so o ADMIN desfaz uma transcricao',
      };
    }
    return {
      tipo: 'valida',
      dados: {
        estado: para,
        conferidoEm: linha.conferidoEm,
        conferidoPorId: linha.conferidoPorId,
        transmitidoEm: null,
        transmitidoPorId: null,
      },
    };
  }
  return { tipo: 'proibida', motivo: 'transicao nao existe' };
}
