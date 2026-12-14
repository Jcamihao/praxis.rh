import { brParaIso } from '../../../../compartilhado/data-br';
import { CODIGOS_PERIODICIDADE } from '../periodicidade';
import { MENSAGENS_FORMULARIO as M } from './mensagens-formulario';
import type { ErrosFormulario } from './mensagens-formulario';

export type FormularioOverridePeriodicidade = {
  empresaClienteId: string;
  codigo: string;
  vigenteDesde: string;
};

export function validarOverridePeriodicidade(
  formulario: FormularioOverridePeriodicidade,
): ErrosFormulario<keyof FormularioOverridePeriodicidade> {
  const erros: ErrosFormulario<keyof FormularioOverridePeriodicidade> = {};
  if (formulario.empresaClienteId === '')
    erros.empresaClienteId = M.escolhaEmpresa;
  if (!CODIGOS_PERIODICIDADE.includes(formulario.codigo as never)) {
    erros.codigo = M.escolhaRegra;
  }
  if (brParaIso(formulario.vigenteDesde) === null) {
    erros.vigenteDesde = M.dataInvalida;
  }
  return erros;
}
