import { somarEvento } from './somas-holerite';
import { HoleriteJson, VerbaHolerite } from './holerite-tipos';

export const MENSAGEM_HOLERITE_INVALIDO = 'holerite invalido';

const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;
const DIGITOS_DE_CPF = 11;

export class HoleriteInvalidoError extends Error {
  constructor() {
    super(MENSAGEM_HOLERITE_INVALIDO);
    this.name = 'HoleriteInvalidoError';
  }
}

export function validarHolerite(holerite: HoleriteJson): void {
  if (!holeriteEhValido(holerite)) throw new HoleriteInvalidoError();
}

function holeriteEhValido(h: HoleriteJson): boolean {
  return (
    COMPETENCIA.test(h.competencia) &&
    textosObrigatoriosPreenchidos(h) &&
    matriculaEhValida(h.empregado.matricula) &&
    cpfNaoRevelaCpfCompleto(h.empregado.cpfMascarado) &&
    h.verbas.every(verbaEhValida) &&
    valoresSaoInteirosSeguros(h) &&
    resumoConfereComVerbas(h)
  );
}

function preenchido(texto: string): boolean {
  return texto.trim() !== '';
}

function textosObrigatoriosPreenchidos(h: HoleriteJson): boolean {
  const textos = [
    h.empresa.nome,
    h.empresa.cnpj,
    h.empregado.nome,
    h.empregado.cpfMascarado,
    h.empregado.cargo,
    h.mensagem,
    ...h.verbas.flatMap((verba) => [verba.codigo, verba.descricao]),
  ];
  return textos.every(preenchido);
}

function matriculaEhValida(matricula: string | undefined): boolean {
  return matricula === undefined || preenchido(matricula);
}

function cpfNaoRevelaCpfCompleto(cpfMascarado: string): boolean {
  return cpfMascarado.replace(/\D/g, '').length < DIGITOS_DE_CPF;
}

function verbaEhValida(verba: VerbaHolerite): boolean {
  return (
    (verba.evento === 'PROVENTO' || verba.evento === 'DEDUCAO') &&
    Number.isSafeInteger(verba.valor) &&
    verba.valor >= 0
  );
}

function valoresSaoInteirosSeguros(h: HoleriteJson): boolean {
  return [
    h.resumo.proventos,
    h.resumo.deducoes,
    h.resumo.liquido,
    h.bases.inss,
    h.bases.irrf,
    h.bases.fgts,
  ].every(Number.isSafeInteger);
}

function resumoConfereComVerbas(h: HoleriteJson): boolean {
  const proventos = somarEvento(h.verbas, 'PROVENTO');
  const deducoes = somarEvento(h.verbas, 'DEDUCAO');
  return (
    h.resumo.proventos === proventos &&
    h.resumo.deducoes === deducoes &&
    h.resumo.liquido === proventos - deducoes
  );
}
