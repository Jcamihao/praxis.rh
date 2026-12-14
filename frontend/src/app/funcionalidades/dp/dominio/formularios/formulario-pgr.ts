import { contemConteudoClinico } from '../conteudo-clinico';
import { GRAUS_RISCO } from '../pgr';
import { MENSAGENS_FORMULARIO as M } from './mensagens-formulario';
import type { ErrosFormulario } from './mensagens-formulario';

export const LIMITE_CARGO_PGR = 120;
export const LIMITE_AGENTES_PGR = 300;

export type FormularioPgr = {
  empresaClienteId: string;
  cargo: string;
  risco: string;
  agentes: string;
};

export function validarPgr(
  formulario: FormularioPgr,
): ErrosFormulario<keyof FormularioPgr> {
  const erros: ErrosFormulario<keyof FormularioPgr> = {};
  if (formulario.empresaClienteId === '')
    erros.empresaClienteId = M.escolhaEmpresa;
  if (!GRAUS_RISCO.includes(formulario.risco as never)) {
    erros.risco = M.escolhaGrau;
  }
  if (formulario.cargo.length > LIMITE_CARGO_PGR) {
    erros.cargo = M.ateCaracteres(LIMITE_CARGO_PGR);
  }
  if (formulario.agentes.trim() === '') erros.agentes = M.informeAgentes;
  else if (contemConteudoClinico(formulario.agentes)) {
    erros.agentes = M.agentesClinicos;
  } else if (formulario.agentes.length > LIMITE_AGENTES_PGR) {
    erros.agentes = M.ateCaracteres(LIMITE_AGENTES_PGR);
  }
  return erros;
}
