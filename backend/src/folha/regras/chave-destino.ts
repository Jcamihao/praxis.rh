import { cnpjValido, cpfValido } from '../../comum/documentos-br';
import { EMAIL_FORMATO } from '../../comum/validacao';

export const TIPOS_CHAVE_PIX = [
  'CPF',
  'CNPJ',
  'EMAIL',
  'TELEFONE',
  'ALEATORIA',
] as const;

export type TipoChavePix = (typeof TIPOS_CHAVE_PIX)[number];

const TELEFONE_COM_DDI = /^\+55\d{10,11}$/;
const CHAVE_ALEATORIA =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALIDADOR_DO_TIPO: Record<TipoChavePix, (valor: string) => boolean> = {
  CPF: cpfValido,
  CNPJ: cnpjValido,
  EMAIL: (valor) => EMAIL_FORMATO.test(valor),
  TELEFONE: (valor) => TELEFONE_COM_DDI.test(valor),
  ALEATORIA: (valor) => CHAVE_ALEATORIA.test(valor),
};

export function ehTipoChavePix(tipo: unknown): tipo is TipoChavePix {
  return (TIPOS_CHAVE_PIX as readonly unknown[]).includes(tipo);
}

export function chavePixValida(tipo: unknown, valor: string): boolean {
  return ehTipoChavePix(tipo) && VALIDADOR_DO_TIPO[tipo](valor);
}
