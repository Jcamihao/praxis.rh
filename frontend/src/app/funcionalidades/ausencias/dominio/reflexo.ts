import { contar } from '../../../compartilhado/contar';

/** Resposta de POST /ausencias/pedidos/:id/estimativa-reflexo. Os deltas vêm em centavos. */
export type CompetenciaReflexo = {
  ano: number;
  mes: number;
  diasAfetados: number;
  deltaDsrCentavos: number;
  deltaVtCentavos: number;
  deltaInssCentavos: number;
};

export type RespostaReflexo = {
  competencias: CompetenciaReflexo[];
  avisos: string[];
};

/** Só falta e férias têm estimativa; atestado e licença não mostram o botão. */
export function temReflexoEstimado(tipo: string): boolean {
  return tipo === 'FALTA' || tipo === 'FERIAS';
}

/** Diferença em reais com sinal: +R$ 12,30, −R$ 4,00, R$ 0,00. Centavos entram como inteiros. */
export function formatarDeltaReais(centavos: number): string {
  const valor = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Math.abs(centavos) / 100);
  if (centavos === 0) return valor;
  return `${centavos > 0 ? '+' : '−'}${valor}`;
}

/** "dezembro de 2026" a partir de ano e mês numéricos. */
export function mesPorExtenso(ano: number, mes: number): string {
  const nome = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(ano, mes - 1, 1)));
  return `${nome} de ${ano}`;
}

/** "2 dias" a partir de diasAfetados. */
export function diasAfetadosTexto(dias: number): string {
  return contar(dias, 'dia', 'dias');
}

export type FalhaReflexo =
  | { tipo: 'mestre-incompleto' }
  | { tipo: 'pedido-longo' }
  | { tipo: 'nao-pendente' }
  | { tipo: 'sem-permissao' }
  | { tipo: 'limite' }
  | { tipo: 'generica' };

/**
 * Classifica a falha da estimativa pelo status e pela mensagem do contrato. O backend manda os
 * textos em minúsculas; aqui só se escolhe o estado da tela. Sem mensagem conhecida, cai em genérica.
 */
export function classificarFalhaReflexo(
  status: number,
  mensagem: string,
): FalhaReflexo {
  const texto = mensagem.trim().toLowerCase();
  if (status === 422 && texto === 'mestre de folha incompleto') {
    return { tipo: 'mestre-incompleto' };
  }
  if (status === 422 && texto === 'pedido longo demais para estimativa') {
    return { tipo: 'pedido-longo' };
  }
  if (status === 409 && texto === 'estimativa so vale para pedido pendente') {
    return { tipo: 'nao-pendente' };
  }
  if (status === 403) return { tipo: 'sem-permissao' };
  if (status === 429) return { tipo: 'limite' };
  return { tipo: 'generica' };
}
