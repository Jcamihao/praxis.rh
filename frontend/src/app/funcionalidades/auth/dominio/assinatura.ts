export type SituacaoAcesso =
  'LIBERADO' | 'AVISO' | 'SOMENTE_LEITURA' | 'BLOQUEADO';

/** Acesso da conta à assinatura, como vem em /auth/eu. Ausente quando a conta não tem assinatura. */
export type Acesso = {
  situacao: SituacaoAcesso;
  diasDeAtraso: number;
  urlPagamento: string | null;
};

export const CODIGO_SOMENTE_LEITURA = 'ASSINATURA_SOMENTE_LEITURA';
export const CODIGO_ASSINATURA_ATRASADA = 'ASSINATURA_ATRASADA';
export const CODIGO_ASSINATURA_CANCELADA = 'ASSINATURA_CANCELADA';

/** Espelha o backend: a partir do dia 2 de atraso a conta fica somente para leitura. */
export const DIAS_ATE_SOMENTE_LEITURA = 2;
/** Espelha o backend: a partir do dia 5 de atraso a conta fica bloqueada. */
export const DIAS_ATE_BLOQUEIO = 5;

export const MENSAGEM_SOMENTE_LEITURA =
  'Sua conta está somente para leitura por atraso no pagamento. Regularize para voltar a salvar.';

export const ACESSO_LIBERADO: Acesso = {
  situacao: 'LIBERADO',
  diasDeAtraso: 0,
  urlPagamento: null,
};

/** Conta sem o campo acesso (sem assinatura) conta como liberada. */
export function acessoDo(perfil: { acesso?: Acesso } | null): Acesso {
  return perfil?.acesso ?? ACESSO_LIBERADO;
}

/** Dias que faltam para a próxima situação; null quando não há próxima (liberada ou bloqueada). */
export function diasParaProximaSituacao(acesso: Acesso): number | null {
  if (acesso.situacao === 'AVISO') {
    return Math.max(1, DIAS_ATE_SOMENTE_LEITURA - acesso.diasDeAtraso);
  }
  if (acesso.situacao === 'SOMENTE_LEITURA') {
    return Math.max(1, DIAS_ATE_BLOQUEIO - acesso.diasDeAtraso);
  }
  return null;
}

/** "1 dia" ou "N dias". */
export function textoDias(dias: number): string {
  return dias === 1 ? '1 dia' : `${dias} dias`;
}

/** Só link https vai para o botão Pagar; qualquer outra coisa vira null. */
export function urlPagamentoSegura(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

export type DadosSuspensao = {
  codigo: string | null;
  urlPagamento: string | null;
};

/** Lê o estado da navegação (ou o history.state após recarregar). Sem dado, a tela ainda serve. */
export function lerDadosSuspensao(estado: unknown): DadosSuspensao {
  const dados = (estado ?? {}) as { codigo?: unknown; urlPagamento?: unknown };
  return {
    codigo: typeof dados.codigo === 'string' ? dados.codigo : null,
    urlPagamento: urlPagamentoSegura(dados.urlPagamento),
  };
}
