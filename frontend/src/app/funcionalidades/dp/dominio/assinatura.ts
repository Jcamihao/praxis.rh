export type MotivoInvalida = 'CONTEUDO_ALTERADO' | 'SELO_INVALIDO';

/** Assinatura como vem do servidor (GET .../assinatura). `valida` já confere selo e conteúdo. */
export type AssinaturaDto = {
  id: string;
  tipo: 'ASO' | 'PGR';
  alvoId: string;
  hashConteudo: string;
  assinadoPorId: string;
  assinadoPorNome: string;
  assinadoEm: string;
  valida: boolean;
  motivo: MotivoInvalida | null;
};

export type SituacaoAssinatura = {
  hashAtual: string;
  assinatura: AssinaturaDto | null;
};

export type SituacaoSelo =
  'ok' | 'none' | 'alterado' | 'invalido' | 'corrigido';

export const ROTULOS_SELO: Record<SituacaoSelo, string> = {
  ok: 'Assinado',
  none: 'Sem assinatura',
  alterado: 'Alterado depois de assinar',
  invalido: 'Selo não conferido',
  corrigido: 'Corrigido',
};

/**
 * Estado do selo para a tela. ASO corrigido vence qualquer assinatura (o servidor
 * não assina corrigido). Assinatura inválida: conteúdo mudou vira alterado; o resto, selo não conferido.
 */
export function situacaoDoSelo(
  situacao: SituacaoAssinatura,
  corrigido = false,
): SituacaoSelo {
  if (corrigido) return 'corrigido';
  const assinatura = situacao.assinatura;
  if (assinatura === null) return 'none';
  if (!assinatura.valida) {
    return assinatura.motivo === 'CONTEUDO_ALTERADO' ? 'alterado' : 'invalido';
  }
  return assinatura.hashConteudo === situacao.hashAtual ? 'ok' : 'alterado';
}

export const TEXTOS_MOTIVO_INVALIDA: Record<MotivoInvalida, string> = {
  CONTEUDO_ALTERADO: 'O conteúdo mudou depois da assinatura.',
  SELO_INVALIDO: 'Não foi possível conferir o selo desta assinatura.',
};
