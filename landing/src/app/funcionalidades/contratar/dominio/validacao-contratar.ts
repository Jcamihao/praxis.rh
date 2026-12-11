import { somenteDigitos } from '../../../compartilhado/dominio/digitos';
import { validarEmail } from '../../../compartilhado/dominio/email';
import type { Regras } from '../../../compartilhado/dominio/regra-validacao';
import { cnpjValido } from './cnpj';

export function validarRazaoSocial(valor: string): string {
  const texto = valor.trim();
  if (!texto) return 'Informe a razão social.';
  if (texto.length < 3) return 'Razão social muito curta. Confira o nome.';
  return '';
}

export function validarCnpj(valor: string): string {
  const digitos = somenteDigitos(valor);
  if (!digitos) return 'Informe o CNPJ.';
  if (digitos.length !== 14)
    return 'O CNPJ tem 14 números. Confira o que falta.';
  if (!cnpjValido(valor)) return 'CNPJ inválido. Confira os números.';
  return '';
}

export function validarNomeResponsavel(valor: string): string {
  const texto = valor.trim();
  if (!texto) return 'Informe o nome do responsável.';
  if (texto.split(/\s+/).length < 2) return 'Informe nome e sobrenome.';
  return '';
}

export function validarTelefone(valor: string): string {
  const digitos = somenteDigitos(valor);
  if (!digitos) return 'Informe um telefone.';
  if (digitos.length < 10) return 'Telefone incompleto. Inclua o DDD.';
  return '';
}

export function validarAceite(_valor: string, marcado: boolean): string {
  return marcado ? '' : 'Para continuar, aceite o contato.';
}

export const REGRAS_CONTRATAR: Regras = {
  email: validarEmail,
  razao: validarRazaoSocial,
  cnpj: validarCnpj,
  nome: validarNomeResponsavel,
  telefone: validarTelefone,
  aceite: validarAceite,
};
