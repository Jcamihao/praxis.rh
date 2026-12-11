import { ok, falha, type Resultado } from './leitura-campos';
import { centavosDoTexto, reais, rotuloVerba } from './folha';

export const TIPOS_RESCISAO = [
  'SEM_JUSTA_CAUSA',
  'PEDIDO',
  'JUSTA_CAUSA',
  'ACORDO',
] as const;
export type TipoRescisao = (typeof TIPOS_RESCISAO)[number];

export const AVISOS_RESCISAO = ['TRABALHADO', 'INDENIZADO', 'NINGUEM'] as const;
export type AvisoRescisao = (typeof AVISOS_RESCISAO)[number];

export type FormularioRescisao = {
  vinculoId: string;
  tipo: TipoRescisao;
  aviso: AvisoRescisao;
  dataDesligamento: string;
  saldoSalariosDias: string;
  feriasVencidasDias: string;
  feriasForaDoConcessivo: boolean;
  avosFeriasProporcionais: string;
  saldoFgts: string;
};

export const FORMULARIO_RESCISAO_VAZIO: FormularioRescisao = {
  vinculoId: '',
  tipo: 'SEM_JUSTA_CAUSA',
  aviso: 'INDENIZADO',
  dataDesligamento: '',
  saldoSalariosDias: '',
  feriasVencidasDias: '30',
  feriasForaDoConcessivo: false,
  avosFeriasProporcionais: '9',
  saldoFgts: '',
};

/** Corpo do RescisaoDto (CONTRATO-FOLHA 10-F). Valores em centavos; data AAAA-MM-DD. */
export type CorpoRescisao = {
  vinculoId: string;
  tipo: TipoRescisao;
  aviso: AvisoRescisao;
  dataDesligamento: string;
  saldoSalariosDias: number;
  feriasVencidasDias: number;
  feriasVencidasForaDoConcessivo: boolean;
  avosFeriasProporcionais: number;
  saldoFgtsCentavos: number;
};

export type VerbaRescisao = {
  codigo: string;
  evento: 'PROVENTO' | 'DEDUCAO';
  valor: number;
};

export type ResultadoRescisao = {
  verbas: VerbaRescisao[];
  proventos: number;
  deducoes: number;
  liquido: number;
  baseFgts: number;
  multaFgts40: number;
  avisos: string[];
};

export type ReciboRescisao = {
  id: string;
  tipo: TipoRescisao;
  dataDesligamento: string;
  resultado: ResultadoRescisao;
};

export type LinhaVerbaRescisao = {
  descricao: string;
  valor: string;
  provento: boolean;
};

export function dataBrParaIso(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const [, dia, mes, ano] = m;
  const data = new Date(Number(ano), Number(mes) - 1, Number(dia));
  if (data.getDate() !== Number(dia) || data.getMonth() !== Number(mes) - 1)
    return null;
  return `${ano}-${mes}-${dia}`;
}

function inteiroEntre(
  texto: string,
  minimo: number,
  maximo: number,
): number | null {
  if (!/^\d+$/.test(texto.trim())) return null;
  const numero = Number(texto);
  return numero >= minimo && numero <= maximo ? numero : null;
}

export function montarCorpoRescisao(
  form: FormularioRescisao,
): Resultado<CorpoRescisao> {
  if (!form.vinculoId) return falha('Escolha a pessoa.');
  const dataDesligamento = dataBrParaIso(form.dataDesligamento);
  if (!dataDesligamento) return falha('Informe a data completa.');
  const saldoSalariosDias = inteiroEntre(form.saldoSalariosDias, 0, 30);
  if (saldoSalariosDias === null) return falha('Informe até 30 dias.');
  const feriasVencidasDias = inteiroEntre(form.feriasVencidasDias, 0, 99999);
  if (feriasVencidasDias === null)
    return falha('Confira os dias de férias vencidas.');
  const avosFeriasProporcionais = inteiroEntre(
    form.avosFeriasProporcionais,
    0,
    12,
  );
  if (avosFeriasProporcionais === null)
    return falha('Os avos de férias vão de 0 a 12.');
  const saldoFgtsCentavos = form.saldoFgts.trim()
    ? centavosDoTexto(form.saldoFgts)
    : 0;
  if (saldoFgtsCentavos === null) return falha('Confira o saldo do FGTS.');
  return ok({
    vinculoId: form.vinculoId,
    tipo: form.tipo,
    aviso: form.aviso,
    dataDesligamento,
    saldoSalariosDias,
    feriasVencidasDias,
    feriasVencidasForaDoConcessivo: form.feriasForaDoConcessivo,
    avosFeriasProporcionais,
    saldoFgtsCentavos,
  });
}

export function linhasDaRescisao(
  resultado: ResultadoRescisao,
): LinhaVerbaRescisao[] {
  return resultado.verbas.map((verba) => ({
    descricao: rotuloVerba(verba.codigo).descricao,
    valor: `${verba.evento === 'PROVENTO' ? '+' : '−'} ${reais(verba.valor)}`,
    provento: verba.evento === 'PROVENTO',
  }));
}
