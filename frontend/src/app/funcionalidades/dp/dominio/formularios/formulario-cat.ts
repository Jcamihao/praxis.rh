import { contemConteudoClinico } from '../conteudo-clinico';
import { brParaIsoDataHora } from '../data-dp';
import { TIPOS_CAT } from '../cat';
import { MENSAGENS_FORMULARIO as M } from './mensagens-formulario';
import type { ErrosFormulario } from './mensagens-formulario';

export const LIMITE_NATUREZA_CAT = 120;

export type FormularioCat = {
  vinculoId: string;
  dataHora: string;
  tipo: string;
  natureza: string;
  /** Opcional: id do afastamento ligado; vazio quando não há. */
  afastamentoId?: string;
};

export function validarCat(
  formulario: FormularioCat,
): ErrosFormulario<keyof FormularioCat> {
  const erros: ErrosFormulario<keyof FormularioCat> = {};
  if (formulario.vinculoId === '') erros.vinculoId = M.escolhaPessoa;
  if (brParaIsoDataHora(formulario.dataHora) === null) {
    erros.dataHora = M.dataHoraInvalida;
  }
  if (!TIPOS_CAT.includes(formulario.tipo as never)) erros.tipo = M.escolhaTipo;
  if (formulario.natureza.trim() === '') erros.natureza = M.informeNatureza;
  else if (contemConteudoClinico(formulario.natureza)) {
    erros.natureza = M.naturezaClinica;
  } else if (formulario.natureza.length > LIMITE_NATUREZA_CAT) {
    erros.natureza = M.ateCaracteres(LIMITE_NATUREZA_CAT);
  }
  return erros;
}
