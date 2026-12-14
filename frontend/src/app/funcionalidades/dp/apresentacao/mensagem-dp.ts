import type { ErroApi } from '../../../nucleo/http/erro-api';
import { mensagemDeFalha } from '../../../compartilhado/mensagem-erro';
import { traduzirMensagemDp } from '../dominio/mensagens-erro-dp';

/** Status em que a mensagem do servidor é de regra e tem texto próprio no mapa. */
const STATUS_COM_MENSAGEM_DO_SERVIDOR = new Set([400, 404, 409, 422]);

/** Falha do DP para a tela: mensagem conhecida vira texto do design; desconhecida cai no padrão da ação. */
export function mensagemDeFalhaDp(falha: unknown, padrao: string): string {
  const erro = falha as Partial<ErroApi> | null;
  if (erro?.mensagem && STATUS_COM_MENSAGEM_DO_SERVIDOR.has(erro.status ?? 0)) {
    return traduzirMensagemDp(erro.mensagem) ?? padrao;
  }
  return mensagemDeFalha(falha, padrao);
}
