import type { ErroApi } from '../../../nucleo/http/erro-api';
import { mensagemDeFalha } from '../../../compartilhado/mensagem-erro';

/** Falha de gravação: a regra de negócio (422) traz frase fixa do contrato; o resto cai no padrão da tela. */
export function mensagemDeGravacao(falha: unknown, padrao: string): string {
  const erro = falha as Partial<ErroApi> | null;
  if (erro?.status === 422 && erro.mensagem) return erro.mensagem;
  return mensagemDeFalha(falha, padrao);
}
