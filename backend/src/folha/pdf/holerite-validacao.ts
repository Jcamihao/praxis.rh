import { somarEvento } from './somas-holerite';
import { HoleriteJson, VerbaHolerite } from './holerite-tipos';

export const MENSAGEM_HOLERITE_INVALIDO = 'holerite invalido';
export const LIMITE_VERBAS = 300;
export const LIMITES_DE_TEXTO = {
  codigo: 12,
  nome: 120,
  cargo: 80,
  matricula: 20,
  cnpj: 18,
} as const;

const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;
const CPF_MASCARADO = /^\*{3}\.\d{3}\.\d{3}-\*{2}$/;
const EVENTOS = ['PROVENTO', 'DEDUCAO'];

export class HoleriteInvalidoError extends Error {
  constructor() {
    super(MENSAGEM_HOLERITE_INVALIDO);
    this.name = 'HoleriteInvalidoError';
  }
}

export function validarHolerite(holerite: HoleriteJson): void {
  if (!estruturaEhValida(holerite) || !valoresSaoValidos(holerite)) {
    throw new HoleriteInvalidoError();
  }
}

function ehTexto(valor: unknown): valor is string {
  return typeof valor === 'string';
}

function ehObjeto(valor: unknown): boolean {
  return typeof valor === 'object' && valor !== null;
}

function estruturaEhValida(h: HoleriteJson): boolean {
  return (
    ehObjeto(h) &&
    ehTexto(h.competencia) &&
    ehObjeto(h.empresa) &&
    ehTexto(h.empresa.nome) &&
    ehTexto(h.empresa.cnpj) &&
    ehObjeto(h.empregado) &&
    ehTexto(h.empregado.nome) &&
    ehTexto(h.empregado.cpfMascarado) &&
    ehTexto(h.empregado.cargo) &&
    (h.empregado.matricula === undefined || ehTexto(h.empregado.matricula)) &&
    Array.isArray(h.verbas) &&
    h.verbas.every(verbaEstruturada) &&
    ehObjeto(h.resumo) &&
    ehObjeto(h.bases) &&
    ehTexto(h.mensagem)
  );
}

function verbaEstruturada(verba: unknown): boolean {
  return (
    ehObjeto(verba) &&
    ehTexto((verba as VerbaHolerite).codigo) &&
    ehTexto((verba as VerbaHolerite).descricao) &&
    ehTexto((verba as VerbaHolerite).evento)
  );
}

function valoresSaoValidos(h: HoleriteJson): boolean {
  return (
    COMPETENCIA.test(h.competencia) &&
    textosEhValidos(h) &&
    h.verbas.length <= LIMITE_VERBAS &&
    h.verbas.every(verbaEhValida) &&
    resumoEhValido(h) &&
    basesSaoValidas(h)
  );
}

function preenchido(texto: string): boolean {
  return texto.trim() !== '';
}

function cabeNoLimite(texto: string, limite: number): boolean {
  return Array.from(texto).length <= limite;
}

function textosEhValidos(h: HoleriteJson): boolean {
  return (
    preenchido(h.empresa.nome) &&
    cabeNoLimite(h.empresa.nome, LIMITES_DE_TEXTO.nome) &&
    preenchido(h.empresa.cnpj) &&
    cabeNoLimite(h.empresa.cnpj, LIMITES_DE_TEXTO.cnpj) &&
    preenchido(h.empregado.nome) &&
    cabeNoLimite(h.empregado.nome, LIMITES_DE_TEXTO.nome) &&
    CPF_MASCARADO.test(h.empregado.cpfMascarado) &&
    preenchido(h.empregado.cargo) &&
    cabeNoLimite(h.empregado.cargo, LIMITES_DE_TEXTO.cargo) &&
    matriculaEhValida(h.empregado.matricula) &&
    preenchido(h.mensagem)
  );
}

function matriculaEhValida(matricula: string | undefined): boolean {
  return (
    matricula === undefined ||
    (preenchido(matricula) &&
      cabeNoLimite(matricula, LIMITES_DE_TEXTO.matricula))
  );
}

function verbaEhValida(verba: VerbaHolerite): boolean {
  return (
    preenchido(verba.codigo) &&
    cabeNoLimite(verba.codigo, LIMITES_DE_TEXTO.codigo) &&
    preenchido(verba.descricao) &&
    EVENTOS.includes(verba.evento) &&
    valorInteiroNaoNegativo(verba.valor)
  );
}

function valorInteiroNaoNegativo(valor: number): boolean {
  return Number.isSafeInteger(valor) && valor >= 0;
}

function resumoEhValido(h: HoleriteJson): boolean {
  const proventos = somarEvento(h.verbas, 'PROVENTO');
  const deducoes = somarEvento(h.verbas, 'DEDUCAO');
  return (
    Number.isSafeInteger(h.resumo.proventos) &&
    Number.isSafeInteger(h.resumo.deducoes) &&
    Number.isSafeInteger(h.resumo.liquido) &&
    h.resumo.proventos === proventos &&
    h.resumo.deducoes === deducoes &&
    h.resumo.liquido === proventos - deducoes
  );
}

function basesSaoValidas(h: HoleriteJson): boolean {
  return [h.bases.inss, h.bases.irrf, h.bases.fgts].every(
    valorInteiroNaoNegativo,
  );
}
