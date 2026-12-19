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

export function mensagemDeCarga(falha: unknown): string {
  return mensagemDeErro(
    falha,
    'Não deu para carregar os usuários. Tente de novo.',
  );
}
