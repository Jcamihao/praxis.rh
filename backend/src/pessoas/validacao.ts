import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { validarCpf } from '../comum/documentos-br';
import type { CampoEditavel } from './campos';

// Regras de formato e validade de cada campo da Pessoa. Usadas pelo candidato (PUT de dados) e pelo
// cadastro (PATCH). 400 = formato; 422 = formato certo mas data impossivel ou no futuro.
// As mensagens nunca trazem o valor digitado.
const TAMANHO_TEXTO = 200;
const TAMANHO_NOME = 120;
const TELEFONE_RE = /^\d{8,15}$/;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

function textoValido(valor: string, campo: string): string {
  const limpo = valor.trim();
  if (limpo === '' || limpo.length > TAMANHO_TEXTO) {
    throw new BadRequestException(`${campo} invalido`);
  }
  return limpo;
}

function nomeValido(valor: string): string {
  const limpo = valor.trim();
  if (limpo === '' || limpo.length > TAMANHO_NOME) {
    throw new BadRequestException('nome invalido');
  }
  return limpo;
}

function telefoneValido(valor: string): string {
  const digitos = valor.replace(/[\s().-]/g, '');
  if (!TELEFONE_RE.test(digitos)) {
    throw new BadRequestException('telefone invalido');
  }
  return digitos;
}

// Formato AAAA-MM-DD (400); data inexistente, como 2026-02-30, ou que nao e passada (422).
function nascimentoValido(valor: string): string {
  if (!DATA_RE.test(valor))
    throw new BadRequestException('nascimento invalido');
  const data = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || diaCivil(data) !== valor) {
    throw new UnprocessableEntityException('nascimento invalido');
  }
  if (valor >= hojeEmSaoPaulo()) {
    throw new UnprocessableEntityException('nascimento deve ser data passada');
  }
  return valor;
}

const VALIDADORES: Record<CampoEditavel, (valor: string) => string> = {
  nome: nomeValido,
  cpf: validarCpf,
  rg: (v) => textoValido(v, 'rg'),
  nascimento: nascimentoValido,
  endereco: (v) => textoValido(v, 'endereco'),
  telefone: telefoneValido,
};

// Valida e devolve o valor ja aparado (ou normalizado, como o telefone so com digitos).
export function validarCampo(campo: CampoEditavel, valor: string): string {
  return VALIDADORES[campo](valor);
}
