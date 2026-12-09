const LIMITE_CARACTERES_PADRAO = 200;
const RETICENCIAS = '...';
const ESCAPES_PDF = /[\\()]/g;
const SUBSTITUTO = '?';
const MAPA_TIPOGRAFICO: Record<string, string> = {
  '€': '\x80',
  '…': '\x85',
  '‘': '\x91',
  '’': '\x92',
  '“': '\x93',
  '”': '\x94',
  '•': '\x95',
  '–': '\x96',
  '—': '\x97',
};

function caractereWinAnsi(caractere: string): string {
  const codigo = caractere.codePointAt(0) ?? 0;
  if (codigo < 0x20) return ' ';
  if (codigo <= 0x7e) return caractere;
  if (caractere in MAPA_TIPOGRAFICO) return MAPA_TIPOGRAFICO[caractere];
  if (codigo >= 0xa0 && codigo <= 0xff) return caractere;
  return SUBSTITUTO;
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
