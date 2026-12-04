import type { ErroApi } from '../../../nucleo/http/erro-api';
import { ErroValidacao } from '../dominio/erro-validacao';

/** Mensagem para a tela: a regra local, a do servidor ou o texto padrão. */
export function mensagemDaFalha(falha: unknown, padrao: string): string {
  if (falha instanceof ErroValidacao) return falha.message;
  return (falha as Partial<ErroApi> | undefined)?.mensagem ?? padrao;
}
