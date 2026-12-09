export type XrefLido = { offsets: number[]; startxref: number };

export function lerXref(pdf: Buffer): XrefLido {
  const texto = pdf.toString('latin1');
  const marcador = /startxref\n(\d+)\n%%EOF\n$/.exec(texto);
  if (!marcador) throw new Error('startxref ausente');
  const inicio = Number(marcador[1]);
  const cabecalho = /^xref\n0 (\d+)\n/.exec(texto.slice(inicio));
  if (!cabecalho) throw new Error('xref ausente');
  const tamanho = Number(cabecalho[1]);
  const corpo = texto.slice(
    inicio + cabecalho[0].length,
    inicio + cabecalho[0].length + tamanho * 20,
  );
  const offsets = Array.from({ length: tamanho }, (_, n) => {
    const entrada = /^(\d{10}) (\d{5}) (n|f) \n$/.exec(
      corpo.slice(n * 20, n * 20 + 20),
    );
    if (!entrada) throw new Error(`entrada xref invalida: ${n}`);
    return Number(entrada[1]);
  });
  return { offsets, startxref: inicio };
}

export function conteudosDasPaginas(pdf: Buffer): string[] {
  const texto = pdf.toString('latin1');
  return Array.from(
    texto.matchAll(/stream\n([\s\S]*?)\nendstream/g),
    (trecho) => trecho[1],
  );
}
