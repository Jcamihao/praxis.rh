import type { ErroApi } from '../../../nucleo/http/erro-api';
import { mensagemDeErro } from '../../../compartilhado/mensagem-erro';
import { ErroValidacao } from '../dominio/erro-validacao';

/** Mensagem para a tela: a regra local, 429/403 com texto próprio, a do servidor ou o texto padrão. */
export function mensagemDaFalha(falha: unknown, padrao: string): string {
  if (falha instanceof ErroValidacao) return falha.message;
  const erro = falha as Partial<ErroApi> | undefined;
  if (erro?.status === 429 || erro?.status === 403)
    return mensagemDeErro(falha, padrao);
  return erro?.mensagem ?? padrao;
}
