import { brParaIso } from '../../../../compartilhado/data-br';
import { contemConteudoClinico } from '../conteudo-clinico';
import { RESULTADOS_ASO, TIPOS_ASO } from '../aso';
import { MENSAGENS_FORMULARIO as M } from './mensagens-formulario';
import type { ErrosFormulario } from './mensagens-formulario';

export const LIMITE_EMISSOR_ASO = 120;
export const LIMITE_OBSERVACAO_ASO = 300;

export type FormularioAso = {
  vinculoId: string;
  tipo: string;
  realizadaEm: string;
  resultado: string;
  emissor: string;
  observacao: string;
};

export function validarAso(
  formulario: FormularioAso,
): ErrosFormulario<keyof FormularioAso> {
  const erros: ErrosFormulario<keyof FormularioAso> = {};
  if (formulario.vinculoId === '') erros.vinculoId = M.escolhaPessoa;
  if (!TIPOS_ASO.includes(formulario.tipo as never)) erros.tipo = M.escolhaTipo;
  if (brParaIso(formulario.realizadaEm) === null) {
    erros.realizadaEm = M.dataInvalida;
  }
  if (!RESULTADOS_ASO.includes(formulario.resultado as never)) {
    erros.resultado = M.escolhaResultado;
  }
  if (formulario.emissor.trim() === '') erros.emissor = M.informeEmissor;
  else if (formulario.emissor.length > LIMITE_EMISSOR_ASO) {
    erros.emissor = M.ateCaracteres(LIMITE_EMISSOR_ASO);
  }
  if (contemConteudoClinico(formulario.observacao)) {
    erros.observacao = M.observacaoClinica;
  } else if (formulario.observacao.length > LIMITE_OBSERVACAO_ASO) {
    erros.observacao = M.ateCaracteres(LIMITE_OBSERVACAO_ASO);
  }
  return erros;
}
