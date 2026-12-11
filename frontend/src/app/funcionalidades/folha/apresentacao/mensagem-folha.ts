import type { ErroApi } from '../../../nucleo/http/erro-api';
import { mensagemDeFalha } from '../../../compartilhado/mensagem-erro';
import { mensagemDeGravacao } from './mensagem-gravacao';

const TEXTOS_HOLERITE = new Map<string, string>([
  [
    'cpf ausente',
    'Esta pessoa está sem CPF no cadastro. Complete o CPF para gerar o holerite.',
  ],
  [
    'holerite invalido',
    'Não foi possível montar o holerite desta linha. Confira os dados da folha.',
  ],
]);

const SEM_MESTRE_NA_COMPETENCIA =
  'Há pessoas sem cadastro de folha (mestre). Complete o cadastro de todas antes de calcular.';

/** Troca a mensagem técnica do backend por frase em português; desconhecida segue como veio. */
export function traduzirMensagemHolerite(mensagem: string): string {
  return TEXTOS_HOLERITE.get(mensagem) ?? mensagem;
}

/** Holerite: 422 traduzido para frase clara; demais falhas seguem o padrão da gravação. */
export function mensagemDeHolerite(falha: unknown, padrao: string): string {
  return traduzirMensagemHolerite(mensagemDeGravacao(falha, padrao));
}

/** Cálculo: 404 de vínculo sem mestre vira frase de ação; demais falhas seguem o padrão. */
export function mensagemDeCalculo(falha: unknown, padrao: string): string {
  const erro = falha as Partial<ErroApi> | null;
  if (erro?.status === 404 && erro.mensagem === 'mestre nao encontrado') {
    return SEM_MESTRE_NA_COMPETENCIA;
  }
  return mensagemDeFalha(falha, padrao);
}
