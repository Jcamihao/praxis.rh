const LIMITE_CARACTERES_PADRAO = 200;
const RETICENCIAS = '...';
const ESCAPES_PDF = /[\\()]/g;

function caractereWinAnsi(caractere: string): string {
  const codigo = caractere.codePointAt(0) ?? 0;
  if (codigo < 0x20) return ' ';
  if ((codigo >= 0x7f && codigo <= 0x9f) || codigo > 0xff) return '?';
  return caractere;
}

export function paraWinAnsi(texto: string): string {
  return Array.from(texto, caractereWinAnsi).join('');
}

export function escaparTextoPdf(texto: string): string {
  return texto.replace(ESCAPES_PDF, (caractere) => `\\${caractere}`);
}

export function truncarTexto(
  texto: string,
  limite = LIMITE_CARACTERES_PADRAO,
): string {
  const caracteres = Array.from(texto);
  if (caracteres.length <= limite) return texto;
  return (
    caracteres.slice(0, limite - RETICENCIAS.length).join('') + RETICENCIAS
  );
}
