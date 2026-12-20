import { CODIGO_ASSINATURA_CANCELADA } from '../dominio/assinatura';

const SUSPENSA = {
  titulo: 'Acesso suspenso.',
  texto: 'O acesso está suspenso por falta de pagamento.',
};

const CANCELADA = {
  titulo: 'Assinatura cancelada.',
  texto: 'A assinatura foi cancelada.',
};

/** Título e texto da tela de suspensão: "cancelada" só quando o servidor disser isso. */
export function textosDaSuspensao(codigo: string | null) {
  return codigo === CODIGO_ASSINATURA_CANCELADA ? CANCELADA : SUSPENSA;
}

export const TEXTOS_ACAO_SUSPENSAO = { pagar: 'Pagar', sair: 'Sair' } as const;
