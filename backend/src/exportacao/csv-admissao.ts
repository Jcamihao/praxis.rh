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

const BOM = String.fromCharCode(0xfeff);
const FIM_DE_LINHA = '\r\n';
const APOSTROFO = "'";
const PREFIXOS_DE_FORMULA = new Set(['=', '+', '-', '@', '\t', '\r', '\n']);
const NUL = String.fromCharCode(0);
const PRECISA_DE_ASPAS = /[",\r\n]/;

function removerNul(valor: string): string {
  return valor.split(NUL).join('');
}

function neutralizarFormula(valor: string): string {
  return PREFIXOS_DE_FORMULA.has(valor.charAt(0)) ? APOSTROFO + valor : valor;
}

function escaparRfc4180(valor: string): string {
  if (!PRECISA_DE_ASPAS.test(valor)) {
    return valor;
  }
  return '"' + valor.replace(/"/g, '""') + '"';
}

function celula(valor: string): string {
  return escaparRfc4180(neutralizarFormula(removerNul(valor)));
}

function registro(valores: readonly string[]): string {
  return valores.map(celula).join(',') + FIM_DE_LINHA;
}

export function gerarCsvAdmissao(linha: LinhaExportacao): string {
  const cabecalho = registro(COLUNAS);
  const dados = registro(COLUNAS.map((coluna) => linha[coluna]));
  return BOM + cabecalho + dados;
}
