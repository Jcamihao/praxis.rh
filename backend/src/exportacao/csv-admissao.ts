import { escreverCsv } from './csv-escrita';

export type LinhaExportacao = {
  empresa: string;
  nome: string;
  cpf: string;
  rg: string;
  nascimento: string;
  endereco: string;
  telefone: string;
  cargo: string;
  dataInicio: string;
};

const COLUNAS: readonly (keyof LinhaExportacao)[] = [
  'empresa',
  'nome',
  'cpf',
  'rg',
  'nascimento',
  'endereco',
  'telefone',
  'cargo',
  'dataInicio',
];

export function gerarCsvAdmissao(linha: LinhaExportacao): string {
  return escreverCsv(COLUNAS, [COLUNAS.map((coluna) => linha[coluna])]);
}
