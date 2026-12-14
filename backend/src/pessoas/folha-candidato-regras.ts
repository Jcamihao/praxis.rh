import { BadRequestException } from '@nestjs/common';
import { hojeEmSaoPaulo } from '../comum/datas';
import { validarCpf } from '../comum/documentos-br';
import { ehDiaCivil } from './regras';

export const ESCOLARIDADES = [
  'ANALFABETO',
  'FUNDAMENTAL_INCOMPLETO',
  'FUNDAMENTAL_COMPLETO',
  'MEDIO_INCOMPLETO',
  'MEDIO_COMPLETO',
  'SUPERIOR_INCOMPLETO',
  'SUPERIOR_COMPLETO',
  'POS_GRADUACAO',
  'MESTRADO',
  'DOUTORADO',
] as const;
export type Escolaridade = (typeof ESCOLARIDADES)[number];

export const TIPOS_CONTA = ['CORRENTE', 'POUPANCA', 'SALARIO'] as const;
export type TipoConta = (typeof TIPOS_CONTA)[number];

export const PARENTESCOS_DEPENDENTE = [
  'FILHO',
  'ENTEADO',
  'CONJUGE',
  'COMPANHEIRO',
  'PAI_MAE',
  'OUTRO',
] as const;
export type ParentescoDependente = (typeof PARENTESCOS_DEPENDENTE)[number];

export const MAXIMO_DEPENDENTES = 10;

export type Banco = {
  banco: string;
  agencia: string;
  conta: string;
  tipo: TipoConta;
};

export type Dependente = {
  nome: string;
  cpf: string;
  nascimento: string;
  parentesco: ParentescoDependente;
};

export type CampoFolha = 'pis' | 'banco' | 'dependentes' | 'escolaridade';
export type DadosFolhaEntrada = Partial<Record<CampoFolha, unknown>>;
export type DadosFolhaValidados = Partial<{
  pis: string | null;
  banco: Banco | null;
  dependentes: Dependente[] | null;
  escolaridade: Escolaridade | null;
}>;

// Mensagens fixas: nunca ecoam o valor digitado.
const MSG_PIS = 'pis invalido';
const MSG_BANCO = 'banco invalido';
const MSG_DEPENDENTES = 'dependentes invalidos';
const MSG_DEPENDENTE_REPETIDO = 'dependente repetido';
const MSG_ESCOLARIDADE = 'escolaridade invalida';

const PESOS_PIS = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const BANCO_RE = /^\d{3}$/;
const AGENCIA_RE = /^\d{1,6}[0-9A-Za-z]?$/;
const CONTA_RE = /^[0-9A-Za-z]{1,12}\d$/;
const NOME_MINIMO = 2;
const NASCIMENTO_MINIMO = '1900-01-01';
const NOME_MAXIMO = 120;

function ehRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function pertence<T extends string>(
  lista: readonly T[],
  valor: unknown,
): valor is T {
  return (
    typeof valor === 'string' && (lista as readonly string[]).includes(valor)
  );
}

function textoAparado(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

// Espacos, pontos e hifens da mascara saem (agencia 1234-5, conta 12345-6).
function semMascara(valor: unknown): string {
  return typeof valor === 'string' ? valor.replace(/[\s.-]/g, '') : '';
}

function digitoDoPis(digitos: string): number {
  const soma = PESOS_PIS.reduce(
    (total, peso, i) => total + Number(digitos[i]) * peso,
    0,
  );
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

// PIS/NIT: 11 digitos com digito verificador (modulo 11). Pontuacao sai; grava so os digitos.
export function validarPis(valor: unknown): string {
  const digitos = typeof valor === 'string' ? valor.replace(/\D/g, '') : '';
  if (
    !/^\d{11}$/.test(digitos) ||
    /^(\d)\1{10}$/.test(digitos) ||
    digitoDoPis(digitos) !== Number(digitos[10])
  ) {
    throw new BadRequestException(MSG_PIS);
  }
  return digitos;
}

export function validarBanco(valor: unknown): Banco {
  if (!ehRegistro(valor)) throw new BadRequestException(MSG_BANCO);
  const banco = semMascara(valor.banco);
  const agencia = semMascara(valor.agencia);
  const conta = semMascara(valor.conta);
  const tipo = valor.tipo;
  if (
    !BANCO_RE.test(banco) ||
    !AGENCIA_RE.test(agencia) ||
    !CONTA_RE.test(conta) ||
    !pertence(TIPOS_CONTA, tipo)
  ) {
    throw new BadRequestException(MSG_BANCO);
  }
  return { banco, agencia, conta, tipo };
}

function cpfDoDependente(valor: unknown): string {
  try {
    return validarCpf(textoAparado(valor));
  } catch {
    throw new BadRequestException(MSG_DEPENDENTES);
  }
}

function validarDependente(valor: unknown): Dependente {
  if (!ehRegistro(valor)) throw new BadRequestException(MSG_DEPENDENTES);
  const nome = textoAparado(valor.nome);
  const nascimento =
    typeof valor.nascimento === 'string' ? valor.nascimento : '';
  const parentesco = valor.parentesco;
  if (
    nome.length < NOME_MINIMO ||
    nome.length > NOME_MAXIMO ||
    !ehDiaCivil(nascimento) ||
    nascimento < NASCIMENTO_MINIMO ||
    nascimento > hojeEmSaoPaulo() ||
    !pertence(PARENTESCOS_DEPENDENTE, parentesco)
  ) {
    throw new BadRequestException(MSG_DEPENDENTES);
  }
  return {
    nome,
    cpf: cpfDoDependente(valor.cpf),
    nascimento,
    parentesco,
  };
}

// Ate 10 dependentes. O mesmo CPF duas vezes na lista e recusado.
export function validarDependentes(valor: unknown): Dependente[] {
  if (!Array.isArray(valor) || valor.length > MAXIMO_DEPENDENTES) {
    throw new BadRequestException(MSG_DEPENDENTES);
  }
  const dependentes = valor.map(validarDependente);
  const cpfs = new Set(dependentes.map((d) => d.cpf));
  if (cpfs.size !== dependentes.length) {
    throw new BadRequestException(MSG_DEPENDENTE_REPETIDO);
  }
  return dependentes;
}

export function validarEscolaridade(valor: unknown): Escolaridade {
  if (!pertence(ESCOLARIDADES, valor)) {
    throw new BadRequestException(MSG_ESCOLARIDADE);
  }
  return valor;
}

const VALIDADORES: Record<CampoFolha, (valor: unknown) => unknown> = {
  pis: validarPis,
  banco: validarBanco,
  dependentes: validarDependentes,
  escolaridade: validarEscolaridade,
};

// Valida so os campos enviados. Chave ausente fica fora (nao mexe); null passa como null (limpa).
export function validarDadosFolha(
  dados: DadosFolhaEntrada,
): DadosFolhaValidados {
  const validados: Partial<Record<CampoFolha, unknown>> = {};
  for (const campo of Object.keys(VALIDADORES) as CampoFolha[]) {
    const valor = dados[campo];
    if (valor === undefined) continue;
    validados[campo] = valor === null ? null : VALIDADORES[campo](valor);
  }
  return validados as DadosFolhaValidados;
}
