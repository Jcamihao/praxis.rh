import { brParaIso } from '../../../../compartilhado/data-br';
import { contemConteudoClinico } from '../conteudo-clinico';
import { ESPECIES_AFASTAMENTO } from '../afastamento';
import { MENSAGENS_FORMULARIO as M } from './mensagens-formulario';
import type { ErrosFormulario } from './mensagens-formulario';

export const LIMITE_OBSERVACAO_AFASTAMENTO = 300;

/** Campos como a tela os guarda: datas em dd/mm/aaaa. */
export type FormularioAfastamento = {
  vinculoId: string;
  especie: string;
  inicio: string;
  fim: string;
  observacao: string;
};

export type FormularioProrrogacao = {
  inicio: string;
  fim: string;
};

export function validarAfastamento(
  formulario: FormularioAfastamento,
): ErrosFormulario<keyof FormularioAfastamento> {
  const erros: ErrosFormulario<keyof FormularioAfastamento> = {};
  if (formulario.vinculoId === '') erros.vinculoId = M.escolhaPessoa;
  if (!ESPECIES_AFASTAMENTO.includes(formulario.especie as never)) {
    erros.especie = M.escolhaEspecie;
  }
  const inicio = brParaIso(formulario.inicio);
  if (formulario.inicio.trim() === '') erros.inicio = M.informeInicio;
  else if (inicio === null) erros.inicio = M.dataInvalida;
  if (formulario.fim.trim() !== '') {
    const fim = brParaIso(formulario.fim);
    if (fim === null) erros.fim = M.dataInvalida;
    else if (inicio !== null && fim < inicio) erros.fim = M.fimAnteriorAoInicio;
  }
  if (contemConteudoClinico(formulario.observacao)) {
    erros.observacao = M.observacaoClinica;
  } else if (formulario.observacao.length > LIMITE_OBSERVACAO_AFASTAMENTO) {
    erros.observacao = M.ateCaracteres(LIMITE_OBSERVACAO_AFASTAMENTO);
  }
  return erros;
}

export function validarProrrogacao(
  formulario: FormularioProrrogacao,
): ErrosFormulario<keyof FormularioProrrogacao> {
  const erros: ErrosFormulario<keyof FormularioProrrogacao> = {};
  const inicio = brParaIso(formulario.inicio);
  const fim = brParaIso(formulario.fim);
  if (inicio === null) erros.inicio = M.dataInvalida;
  if (fim === null) erros.fim = M.dataInvalida;
  else if (inicio !== null && fim < inicio) erros.fim = M.fimAnteriorAoInicio;
  return erros;
}

/** Encerrar: o fim não pode ser antes do início já gravado (AAAA-MM-DD). */
export function validarEncerramento(
  formulario: { fim: string },
  inicioIso: string,
): ErrosFormulario<'fim'> {
  const fim = brParaIso(formulario.fim);
  if (fim === null) return { fim: M.dataInvalida };
  if (fim < inicioIso) return { fim: M.fimAnteriorAoInicio };
  return {};
}
