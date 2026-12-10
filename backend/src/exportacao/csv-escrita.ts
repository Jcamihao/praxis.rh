// Escritor CSV compartilhado (admissao e folha): BOM UTF-8, CRLF, aspas RFC 4180 e NUL removido.
// Texto com = + - @ ou tab na frente ganha apostrofo (contra injecao de formula). Inteiro seguro
// sai como esta: -123 continua -123.
const BOM = String.fromCharCode(0xfeff);
const FIM_DE_LINHA = '\r\n';
const APOSTROFO = "'";
const PREFIXOS_DE_FORMULA = new Set(['=', '+', '-', '@', '\t', '\r', '\n']);
const NUL = String.fromCharCode(0);
const PRECISA_DE_ASPAS = /[",\r\n]/;

export type CelulaCsv = string | number;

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

function celula(valor: CelulaCsv): string {
  if (typeof valor === 'number') {
    if (!Number.isSafeInteger(valor))
      throw new Error('celula numerica invalida');
    return String(valor);
  }
  return escaparRfc4180(neutralizarFormula(removerNul(valor)));
}

function registro(valores: readonly CelulaCsv[]): string {
  return valores.map(celula).join(',') + FIM_DE_LINHA;
}

export function escreverCsv(
  cabecalho: readonly string[],
  linhas: readonly (readonly CelulaCsv[])[],
): string {
  return BOM + registro(cabecalho) + linhas.map((l) => registro(l)).join('');
}
