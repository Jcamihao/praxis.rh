export type FormatoExportacao = 'json' | 'csv';

/** Resposta de POST /folha/exportacao: os dois arquivos vêm como texto (CONTRATO-FOLHA 10-I). */
export type ArquivosExportacao = Record<FormatoExportacao, string>;

export type CorpoExportacao = {
  empresaClienteId: string;
  competencia: string;
};

const TIPO_ARQUIVO: Record<FormatoExportacao, string> = {
  json: 'application/json',
  csv: 'text/csv;charset=utf-8',
};

/** Competência no formato AAAA-MM que a API espera. */
export function competenciaParaApi(ano: number, mes: number): string {
  return `${ano}-${String(mes).padStart(2, '0')}`;
}

export function nomeDoArquivoExportacao(
  ano: number,
  mes: number,
  formato: FormatoExportacao,
): string {
  return `folha-${competenciaParaApi(ano, mes)}.${formato}`;
}

export function tipoDoArquivoExportacao(formato: FormatoExportacao): string {
  return TIPO_ARQUIVO[formato];
}
