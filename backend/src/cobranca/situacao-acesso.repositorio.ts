export type FaturaEmAberto = {
  vencimentoEm: Date;
  urlPagamento: string | null;
};

export type FatosDeCobranca = {
  assinaturaCanceladaEm: Date | null;
  // Fatura ABERTA ou VENCIDA de menor vencimento (a mais antiga em aberto).
  faturaEmAberto: FaturaEmAberto | null;
};

export abstract class SituacaoAcessoRepositorio {
  // null = escritorio sem assinatura (contas anteriores a cobranca: nunca bloqueiam).
  abstract buscar(escritorioId: string): Promise<FatosDeCobranca | null>;
}
