import { brParaIso } from '../../../compartilhado/data-br';
import { centavosDoTexto } from './folha';
import {
  bpsDoPercentual,
  falha,
  inteiroDoTexto,
  ok,
  type Resultado,
} from './leitura-campos';

export type ParametrosConvencao = {
  adicionalHe50Bps?: number;
  adicionalHe100Bps?: number;
  adicionalNoturnoBps?: number;
  pisoSalarialCentavos?: number;
  limiteHeMensalMinutos?: number;
  diasAvisoPrevio?: number;
};

export type ConvencaoFolha = {
  id: string;
  nome: string;
  de: string;
  ate: string | null;
  parametros: ParametrosConvencao;
  empresaClienteId: string;
  arquivoId: string | null;
};

export type CorpoConvencao = {
  nome: string;
  de: string;
  ate?: string;
  parametros: ParametrosConvencao;
  arquivoId?: string;
};

export type FormularioConvencao = {
  nome: string;
  de: string;
  ate: string;
  he50: string;
  he100: string;
  noturno: string;
  piso: string;
  limiteHe: string;
  avisoPrevio: string;
};

export const FORMULARIO_CONVENCAO_VAZIO: FormularioConvencao = {
  nome: '',
  de: '',
  ate: '',
  he50: '50',
  he100: '100',
  noturno: '20',
  piso: '2050,00',
  limiteHe: '2640',
  avisoPrevio: '30',
};

export function convencaoAberta(convencao: ConvencaoFolha): boolean {
  return convencao.ate === null;
}

export function montarConvencao(
  f: FormularioConvencao,
): Resultado<CorpoConvencao> {
  const nome = f.nome.trim();
  if (nome.length < 3)
    return falha('Nome da convenção precisa de 3 letras ou mais.');
  const de = brParaIso(f.de.trim());
  if (!de) return falha('Informe a data de início completa.');
  const ate = f.ate.trim() ? brParaIso(f.ate.trim()) : null;
  if (f.ate.trim() && !ate) return falha('Informe a data fim completa.');
  const parametros = lerParametros(f);
  if (!parametros.ok) return parametros;
  return ok({ nome, de, ...(ate && { ate }), parametros: parametros.valor });
}

/** Encerrar só põe a data fim; os parâmetros e o arquivo da convenção seguem como estão. */
export function encerrarConvencao(
  convencao: ConvencaoFolha,
  ateTexto: string,
): Resultado<CorpoConvencao> {
  const ate = brParaIso(ateTexto.trim());
  if (!ate) return falha('Informe a data fim completa.');
  if (ate < convencao.de) return falha('A data fim vem antes do início.');
  return ok({
    nome: convencao.nome,
    de: convencao.de,
    ate,
    parametros: convencao.parametros,
    ...(convencao.arquivoId && { arquivoId: convencao.arquivoId }),
  });
}

function lerParametros(f: FormularioConvencao): Resultado<ParametrosConvencao> {
  const he50 = lerPercentualOpcional(f.he50);
  const he100 = lerPercentualOpcional(f.he100);
  const noturno = lerPercentualOpcional(f.noturno);
  const piso = f.piso.trim() ? centavosDoTexto(f.piso) : undefined;
  const limite = f.limiteHe.trim() ? inteiroDoTexto(f.limiteHe) : undefined;
  const aviso = f.avisoPrevio.trim()
    ? inteiroDoTexto(f.avisoPrevio)
    : undefined;
  const todos = [he50, he100, noturno, piso, limite, aviso];
  if (todos.some((v) => v === null))
    return falha('Confira os parâmetros da convenção.');
  return ok({
    adicionalHe50Bps: he50 ?? undefined,
    adicionalHe100Bps: he100 ?? undefined,
    adicionalNoturnoBps: noturno ?? undefined,
    pisoSalarialCentavos: piso ?? undefined,
    limiteHeMensalMinutos: limite ?? undefined,
    diasAvisoPrevio: aviso ?? undefined,
  });
}

function lerPercentualOpcional(texto: string): number | null | undefined {
  if (!texto.trim()) return undefined;
  return bpsDoPercentual(texto) ?? null;
}
