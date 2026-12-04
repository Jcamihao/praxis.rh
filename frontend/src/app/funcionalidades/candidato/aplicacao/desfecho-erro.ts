import type { ErroApi } from '../../../nucleo/http/erro-api';
import {
  MENSAGEM_CPF_INVALIDO,
  MENSAGEM_DATA_INVALIDA,
} from '../dominio/dados-pessoais';
import { mensagemErroArquivo } from '../dominio/regras-arquivo';

export type AcaoCandidato = 'abrir' | 'salvar' | 'enviar';

/** O que a tela faz com a falha: tela própria, ou mensagem no lugar. */
export type Desfecho =
  | { tipo: 'LINK_INVALIDO' }
  | { tipo: 'FECHADA' }
  | { tipo: 'MENSAGEM'; mensagem: string };

const FALHA_POR_ACAO: Record<AcaoCandidato, string> = {
  abrir: 'Não foi possível abrir agora. Tente de novo.',
  salvar: 'Não foi possível salvar agora. Tente de novo.',
  enviar: 'Não foi possível enviar agora. Tente de novo.',
};

/** 404 é sempre o mesmo: o candidato não fica sabendo o motivo. */
export function desfechoDoErro(erro: ErroApi, acao: AcaoCandidato): Desfecho {
  switch (erro.status) {
    case 404:
      return { tipo: 'LINK_INVALIDO' };
    case 409:
      return { tipo: 'FECHADA' };
    case 413:
      return mensagem(mensagemErroArquivo('GRANDE'));
    case 415:
      return mensagem(mensagemErroArquivo('FORMATO'));
    case 422:
      return mensagem(
        erro.mensagem.toLowerCase().includes('cpf')
          ? MENSAGEM_CPF_INVALIDO
          : MENSAGEM_DATA_INVALIDA,
      );
    case 429:
      return mensagem(
        acao === 'enviar'
          ? 'Muitos envios. Tente mais tarde.'
          : textoDeEspera(erro.retryAfterSegundos),
      );
    case 400:
      return mensagem(
        acao === 'enviar'
          ? mensagemErroArquivo('VAZIO')
          : 'Confira os dados e tente de novo.',
      );
    default:
      return mensagem(FALHA_POR_ACAO[acao]);
  }
}

function mensagem(texto: string): Desfecho {
  return { tipo: 'MENSAGEM', mensagem: texto };
}

const SEGUNDOS_POR_MINUTO = 60;

function textoDeEspera(segundos: number | undefined): string {
  if (!segundos) return 'Muitas tentativas. Tente mais tarde.';
  if (segundos <= SEGUNDOS_POR_MINUTO) {
    return `Muitas tentativas. Tente de novo em ${segundos} segundos.`;
  }
  const minutos = Math.ceil(segundos / SEGUNDOS_POR_MINUTO);
  return `Muitas tentativas. Tente de novo em ${minutos} minutos.`;
}
