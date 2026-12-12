export const TAMANHO_PAGINA_A4 = { largura: 595, altura: 842 };

const CABECALHO = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
const OBJETO_CATALOGO = 1;
const OBJETO_PAGINAS = 2;
const OBJETO_FONTE_REGULAR = 3;
const OBJETO_FONTE_NEGRITO = 4;
const PRIMEIRO_OBJETO_PAGINA = 5;

export function escreverPdf(conteudosDasPaginas: string[]): Buffer {
  if (conteudosDasPaginas.some(temCaractereAcimaDeLatin1)) {
    throw new Error('conteudo fora de latin1');
  }
  return serializar(montarObjetos(conteudosDasPaginas));
}

function temCaractereAcimaDeLatin1(conteudo: string): boolean {
  return Array.from(conteudo).some(
    (caractere) => (caractere.codePointAt(0) ?? 0) > 0xff,
  );
}

function montarObjetos(conteudos: string[]): string[] {
  const objetos: string[] = [];
  objetos[OBJETO_CATALOGO] =
    `<< /Type /Catalog /Pages ${OBJETO_PAGINAS} 0 R >>`;
  objetos[OBJETO_PAGINAS] =
    `<< /Type /Pages /Kids [${referenciasDasPaginas(conteudos.length)}] /Count ${conteudos.length} >>`;
  objetos[OBJETO_FONTE_REGULAR] = fonte('Helvetica');
  objetos[OBJETO_FONTE_NEGRITO] = fonte('Helvetica-Bold');
  conteudos.forEach((conteudo, indice) => {
    const numeroPagina = PRIMEIRO_OBJETO_PAGINA + indice * 2;
    objetos[numeroPagina] = paginaComConteudo(numeroPagina + 1);
    objetos[numeroPagina + 1] = fluxoDeConteudo(conteudo);
  });
  return objetos;
}

function referenciasDasPaginas(quantidade: number): string {
  return Array.from(
    { length: quantidade },
    (_, indice) => `${PRIMEIRO_OBJETO_PAGINA + indice * 2} 0 R`,
  ).join(' ');
}

function fonte(nome: string): string {
  return `<< /Type /Font /Subtype /Type1 /BaseFont /${nome} /Encoding /WinAnsiEncoding >>`;
}

function paginaComConteudo(numeroConteudo: number): string {
  const { largura, altura } = TAMANHO_PAGINA_A4;
  return [
    `<< /Type /Page /Parent ${OBJETO_PAGINAS} 0 R`,
    `/MediaBox [0 0 ${largura} ${altura}]`,
    `/Resources << /Font << /F1 ${OBJETO_FONTE_REGULAR} 0 R /F2 ${OBJETO_FONTE_NEGRITO} 0 R >> >>`,
    `/Contents ${numeroConteudo} 0 R >>`,
  ].join(' ');
}

function fluxoDeConteudo(conteudo: string): string {
  return `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`;
}

function serializar(objetos: string[]): Buffer {
  const partes: Buffer[] = [binario(CABECALHO)];
  const deslocamentos: number[] = [];
  let posicao = CABECALHO.length;
  for (let numero = 1; numero < objetos.length; numero++) {
    const bloco = `${numero} 0 obj\n${objetos[numero]}\nendobj\n`;
    deslocamentos[numero] = posicao;
    partes.push(binario(bloco));
    posicao += bloco.length;
  }
  partes.push(binario(tabelaXref(deslocamentos, objetos.length)));
  partes.push(binario(finalDoArquivo(objetos.length, posicao)));
  return Buffer.concat(partes);
}

function finalDoArquivo(tamanho: number, inicioXref: number): string {
  return `trailer\n<< /Size ${tamanho} /Root ${OBJETO_CATALOGO} 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
}

function tabelaXref(deslocamentos: number[], tamanho: number): string {
  const entradas = Array.from({ length: tamanho }, (_, numero) => {
    if (numero === 0) return '0000000000 65535 f \n';
    return `${String(deslocamentos[numero]).padStart(10, '0')} 00000 n \n`;
  });
  return `xref\n0 ${tamanho}\n${entradas.join('')}`;
}

function binario(texto: string): Buffer {
  return Buffer.from(texto, 'latin1');
}
