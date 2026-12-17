import { mensagemDeErro } from '../../../compartilhado/mensagem-erro';
import type { ErroApi } from '../../../nucleo/http/erro-api';

export const MENSAGEM_CONVITE_INVALIDO =
  'Convite inválido ou expirado. Peça um novo ao administrador.';

export function mensagemDeAceite(falha: unknown): string {
  const erro = falha as Partial<ErroApi> | null;
  const status = erro?.status;
  if (status === 422 && erro?.mensagem) return erro.mensagem;
  if (status === 429)
    return mensagemDeErro(falha, 'Muitas tentativas. Tente mais tarde.');
  if (status === 0) {
    return 'Não sabemos se a senha foi definida. Tente entrar; se não der, peça um novo convite.';
  }
  if (status === 400 || status === 401 || status === 404 || status === 410) {
    return MENSAGEM_CONVITE_INVALIDO;
  }
  return 'Não deu para definir a senha. Tente de novo.';
}
