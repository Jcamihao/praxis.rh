import type { ErroApi } from '../../../nucleo/http/erro-api';
import {
  MENSAGEM_SERVIDOR_FERIAS,
  MENSAGEM_SERVIDOR_SOBREPOSTO,
} from '../dominio/mensagens-erro-dp';
import { mensagemDeFalhaDp } from './mensagem-dp';

/** Aviso rosa do modal: título curto e, se houver, uma linha de explicação. */
export type AvisoModalDp = {
  titulo: string;
  detalhe: string;
  /** Resultado desconhecido: a gravação pode ter acontecido. Não repetir; conferir a tela. */
  desconhecido: boolean;
};

export const DETALHE_CONFLITO_FERIAS =
  'Ajuste as férias em Ausências antes de registrar o afastamento.';
export const TITULO_RESULTADO_DESCONHECIDO =
  'Não deu para confirmar se salvou. Confira a tela antes de tentar de novo.';

/** Sem resposta do servidor (rede) ou erro 5xx: não dá para saber se gravou. */
export function resultadoDesconhecido(erro: Partial<ErroApi> | null): boolean {
  const status = erro?.status ?? 0;
  return status === 0 || status >= 500;
}

/** Falha de gravação simples para o modal: não gravou (texto do design ou o padrão da ação) ou resultado desconhecido. */
export function avisoDeFalhaGravacao(
  falha: unknown,
  padrao: string,
): AvisoModalDp {
  if (resultadoDesconhecido(falha as Partial<ErroApi> | null)) {
    return {
      titulo: TITULO_RESULTADO_DESCONHECIDO,
      detalhe: '',
      desconhecido: true,
    };
  }
  return {
    titulo: mensagemDeFalhaDp(falha, padrao),
    detalhe: '',
    desconhecido: false,
  };
}

/** Falha de gravação de afastamento para o modal: três resultados (não gravou, conflito explicado, desconhecido). */
export function avisoDeFalhaAfastamento(
  falha: unknown,
  padrao: string,
  nomeDaPessoa: string,
): AvisoModalDp {
  const erro = falha as Partial<ErroApi> | null;
  if (resultadoDesconhecido(erro)) {
    return {
      titulo: TITULO_RESULTADO_DESCONHECIDO,
      detalhe: '',
      desconhecido: true,
    };
  }
  const titulo = mensagemDeFalhaDp(falha, padrao);
  if (erro?.mensagem === MENSAGEM_SERVIDOR_FERIAS) {
    return {
      titulo: `Este período cruza as férias de ${nomeDaPessoa}.`,
      detalhe: DETALHE_CONFLITO_FERIAS,
      desconhecido: false,
    };
  }
  if (erro?.mensagem === MENSAGEM_SERVIDOR_SOBREPOSTO) {
    return {
      titulo,
      detalhe: `${nomeDaPessoa} já tem um afastamento neste período.`,
      desconhecido: false,
    };
  }
  return { titulo, detalhe: '', desconhecido: false };
}
