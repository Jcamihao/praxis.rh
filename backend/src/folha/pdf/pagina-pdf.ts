import { larguraTexto } from './metricas-helvetica';
import { escaparTextoPdf, paraWinAnsi } from './texto-pdf';

export type Alinhamento = 'esquerda' | 'direita';
export type OpcoesTexto = {
  tamanho: number;
  negrito?: boolean;
  alinhamento?: Alinhamento;
};
export type ElementoPagina = {
  altura: number;
  desenhar: (pagina: PaginaPdf, y: number) => void;
};

const FONTE_REGULAR = 'F1';
const FONTE_NEGRITO = 'F2';
const ESPESSURA_LINHA = '0.5 w';

function numero(valor: number): string {
  return valor.toFixed(2);
}

export class PaginaPdf {
  private readonly operacoes: string[] = [];

  texto(x: number, y: number, texto: string, opcoes: OpcoesTexto): void {
    const textoWinAnsi = paraWinAnsi(texto);
    const negrito = opcoes.negrito === true;
    const largura = larguraTexto(textoWinAnsi, opcoes.tamanho, negrito);
    const xInicial = opcoes.alinhamento === 'direita' ? x - largura : x;
    const fonte = negrito ? FONTE_NEGRITO : FONTE_REGULAR;
    const conteudo = escaparTextoPdf(textoWinAnsi);
    this.operacoes.push(
      `BT /${fonte} ${opcoes.tamanho} Tf ${numero(xInicial)} ${numero(y)} Td (${conteudo}) Tj ET`,
    );
  }

  linha(x1: number, y1: number, x2: number, y2: number): void {
    this.operacoes.push(
      `${numero(x1)} ${numero(y1)} m ${numero(x2)} ${numero(y2)} l S`,
    );
  }

  retanguloPreenchido(
    x: number,
    y: number,
    largura: number,
    altura: number,
    cinza: number,
  ): void {
    this.operacoes.push(
      `${numero(cinza)} g ${numero(x)} ${numero(y)} ${numero(largura)} ${numero(altura)} re f 0 g`,
    );
  }

  conteudo(): string {
    return [ESPESSURA_LINHA, ...this.operacoes].join('\n');
  }
}
