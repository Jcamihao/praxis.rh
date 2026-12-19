import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../compartilhado/mensagem-erro';
import type { ErroApi } from '../../../nucleo/http/erro-api';

export const MENSAGEM_RESULTADO_INCERTO =
  'Não sabemos se a mudança foi salva. Confira a lista antes de tentar de novo.';

/** Escrita: falha de rede não diz se foi salva, então manda conferir a lista (sem repetir sozinho). */
export function mensagemDeEscrita(falha: unknown, padrao: string): string {
  const erro = falha as Partial<ErroApi> | null;
  if (erro?.status === 0) return MENSAGEM_RESULTADO_INCERTO;
  return mensagemDeFalha(falha, padrao);
}

const MENSAGEM_JA_ATIVO = 'Este usuário não está desativado.';
const MENSAGEM_LIMITE_CONVITES = 'Muitos convites enviados. Tente mais tarde.';

/** Reativar: 409 (não está desativado) e 429 (limite de convites) têm texto próprio; rede cai na conferência. */
export function mensagemDeReativacao(falha: unknown): string {
  const status = (falha as Partial<ErroApi> | null)?.status;
  if (status === 409) return MENSAGEM_JA_ATIVO;
  if (status === 429) return MENSAGEM_LIMITE_CONVITES;
  return mensagemDeEscrita(falha, 'Não deu para reativar. Tente de novo.');
}

export function mensagemDeCarga(falha: unknown): string {
  return mensagemDeErro(
    falha,
    'Não deu para carregar os usuários. Tente de novo.',
  );
}
