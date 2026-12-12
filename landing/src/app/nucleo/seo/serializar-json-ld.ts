const SUBSTITUICOES: Readonly<Record<string, string>> = {
  '<': '\\u003c',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

export function serializarJsonLd(dados: object): string {
  return JSON.stringify(dados).replace(
    /[<\u2028\u2029]/g,
    (caractere) => SUBSTITUICOES[caractere],
  );
}
