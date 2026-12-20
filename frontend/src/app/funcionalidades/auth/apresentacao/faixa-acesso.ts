import {
  type Acesso,
  diasParaProximaSituacao,
  textoDias,
  urlPagamentoSegura,
} from '../dominio/assinatura';

export type FaixaAcesso = {
  texto: string;
  alerta: boolean;
  urlPagamento: string | null;
};

const FALE_COM_ADMIN = 'Fale com o administrador da conta.';

/** Faixa da moldura: só em AVISO e SOMENTE_LEITURA. Pagar só para administrador e só com link https. */
export function faixaDeAcesso(
  acesso: Acesso,
  ehAdmin: boolean,
): FaixaAcesso | null {
  const dias = diasParaProximaSituacao(acesso);
  if (dias === null) return null;
  const alerta = acesso.situacao === 'SOMENTE_LEITURA';
  const situacao = alerta
    ? `Conta somente para leitura. Em ${textoDias(dias)} será bloqueada.`
    : `Fatura em atraso. Em ${textoDias(dias)} a conta vira somente leitura.`;
  if (!ehAdmin) {
    return {
      texto: `${situacao} ${FALE_COM_ADMIN}`,
      alerta,
      urlPagamento: null,
    };
  }
  return {
    texto: situacao,
    alerta,
    urlPagamento: urlPagamentoSegura(acesso.urlPagamento),
  };
}
